# Mandar el código por correo

Esta guía explica cómo sale el código para entrar desde la API hasta la bandeja de la persona. Los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`: `mail/EmailCodeSender.java`, `mail/CodeEmail.java`, `security/CodeSender.java`, `security/LogCodeSender.java` y `service/AuthService.java`. La configuración vive en `application.properties`, `application-dev.properties` y `.env.example`, y Mailpit en `docker-compose.yml`.

## Qué problema resuelve

Hasta la Fase 14, el código solo se escribía en el log de la API. En desarrollo daba igual, porque la app lo mostraba en pantalla, pero en producción nadie podría entrar. Hacían falta cuatro cosas:

- Un canal gratis. SMS y WhatsApp cobran por mensaje; el correo no. Por eso el teléfono dejó de servir para entrar (migración V8).
- Una forma de mandar correos que no ate el código a un proveedor: SMTP.
- Una forma de probar sin mandar correos de verdad: Mailpit en desarrollo y GreenMail en las pruebas.
- Una respuesta honesta cuando el correo no sale.

## El recorrido completo

1. Ana escribe su correo y toca Mandar código. La app hace `POST /api/auth/code` con `{ "email": "ana@ejemplo.com" }`.
2. `AuthService.requestLoginCode` revisa que el correo tenga forma de correo, busca a Ana y saca el nombre de su pastelería.
3. `sendCode` genera el código, guarda su hash en `login_codes` y, al final, llama a `codeSender.send(...)`.
4. Spring le dio a `AuthService` un `EmailCodeSender`, porque `pedidos.mail.enabled` es `true`. Este arma el correo con `CodeEmail` y se lo pasa a `JavaMailSender`.
5. `JavaMailSender` abre una conexión SMTP con el servidor que dice `spring.mail.host` (Mailpit en desarrollo, Gmail en producción) y le entrega el mensaje.
6. Si todo sale bien, el método termina, la transacción hace commit y la API responde 202 con `sentTo`.
7. Si el servidor de correo falla, `EmailCodeSender` lanza `EmailNotSentException`, la transacción se deshace y `GlobalExceptionHandler` responde 503.

## SMTP en pocas palabras

SMTP (Simple Mail Transfer Protocol) es el protocolo con el que los programas se pasan correos. La API se conecta a un servidor SMTP, se identifica con usuario y contraseña, dice de quién es y para quién, y manda el contenido. Ese servidor se encarga de que llegue.

Los puertos más comunes:

- **587 con STARTTLS**: la conexión empieza sin cifrar y, antes de mandar la contraseña, las dos partes acuerdan cifrarla. Es lo que usa Gmail.
- **1025**: el puerto de Mailpit. No pide contraseña ni cifrado, porque solo escucha en tu computadora.

Por eso `.env.example` trae `MAIL_SMTP_AUTH` y `MAIL_STARTTLS`: con Gmail van en `true` y con Mailpit en `false`.

## Spring Mail: quién crea `JavaMailSender`

En `pom.xml` agregamos `spring-boot-starter-mail`. Al arrancar, la autoconfiguración de Spring Boot ve que existe la línea `spring.mail.host` y crea un bean `JavaMailSender` con esos datos. Nosotros nunca escribimos `new JavaMailSenderImpl()`: lo pedimos en el constructor y Spring lo inyecta.

```java
public EmailCodeSender(JavaMailSender mailSender, CodeMailProperties properties) {
    this.mailSender = mailSender;
    this.properties = properties;
}
```

Las líneas de `application.properties` leen variables de entorno con valor por defecto:

```properties
spring.mail.host=${MAIL_HOST:localhost}
spring.mail.port=${MAIL_PORT:1025}
```

`${MAIL_HOST:localhost}` quiere decir: usa la variable `MAIL_HOST` y, si no existe, `localhost`. Así, en desarrollo no hay que configurar nada y en producción se cambian solo las variables.

## Dos implementaciones de una interfaz

`AuthService` no sabe cómo se manda el código. Solo conoce la interfaz:

```java
public interface CodeSender {
    void send(EmailAddress to, String code, String shopName, Duration validFor);
}
```

Hay dos clases que la implementan, y Spring crea solo una según la configuración:

```java
@Component
@ConditionalOnProperty(name = "pedidos.mail.enabled", havingValue = "true")
public class EmailCodeSender implements CodeSender { ... }

@Component
@ConditionalOnProperty(name = "pedidos.mail.enabled", havingValue = "false", matchIfMissing = true)
public class LogCodeSender implements CodeSender { ... }
```

`@ConditionalOnProperty` le dice a Spring: crea este bean solo si la propiedad tiene este valor. `matchIfMissing = true` hace que `LogCodeSender` también se use cuando la propiedad no existe. Si las dos condiciones se cumplieran a la vez, Spring no sabría cuál inyectar y no arrancaría; por eso son opuestas.

Este es el beneficio de la inyección de dependencias: cambiar cómo se manda el código no tocó `AuthService`, y las pruebas de `AuthServiceTest` siguen usando un `CodeSender` falso de Mockito.

| Dónde | `pedidos.mail.enabled` | Quién manda |
|---|---|---|
| Pruebas | `false` (valor por defecto) | `LogCodeSender` |
| `./mvnw spring-boot:run` (perfil dev) | `true` | `EmailCodeSender` hacia Mailpit |
| Producción | `true` en el `.env` | `EmailCodeSender` hacia Gmail |

## El correo: texto simple y HTML

`CodeEmail` arma el asunto y el cuerpo. Está separado de `EmailCodeSender` para poder probar el contenido sin un servidor de correo (`CodeEmailTest`).

El correo va en dos versiones dentro del mismo mensaje (`multipart/alternative`): texto simple y HTML. El programa de correo muestra la que pueda. Además, los filtros de spam desconfían de los correos que solo traen HTML.

```java
MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
helper.setText(email.text(), email.html());
```

El `true` dice que el mensaje lleva varias partes. `UTF-8` hace que los acentos y la ñ lleguen bien.

El nombre de la pastelería lo escribe la dueña, así que antes de meterlo al HTML pasa por `HtmlUtils.htmlEscape(shopName, "UTF-8")`. Si alguien se llamara `Pan <b>Dulce</b>`, el correo mostraría esas letras tal cual y no las volvería negritas. Con el segundo argumento, `"UTF-8"`, solo se escapan los caracteres peligrosos (`<`, `>`, `&`, comillas). Sin él, Spring también convierte la `í` en `&iacute;`; el correo se ve igual, pero la prueba que busca "Pastelería" fallaba.

## Cuando el correo no sale

`JavaMailSender.send` lanza `MailException` si no puede conectarse o el servidor rechaza el mensaje. `EmailCodeSender` la atrapa y lanza la nuestra:

```java
} catch (MailException | MessagingException e) {
    log.error("No se pudo mandar el código a {}", to, e);
    throw new EmailNotSentException(NOT_SENT, e);
}
```

Tres detalles:

- **El log no lleva el código.** Quien lea el log de producción no debe poder entrar a la cuenta de nadie.
- **`EmailNotSentException` es una `RuntimeException`.** Por defecto, `@Transactional` solo deshace la transacción con excepciones no revisadas. Como el envío es lo último del método, el código que se acababa de guardar desaparece.
- **503 Service Unavailable.** El error no es de la persona (eso sería 400) ni un error desconocido (500): un servicio del que depende la API no respondió y puede intentar otra vez.

Como la persona espera la respuesta mientras se manda el correo, un servidor colgado dejaría la pantalla cargando. Las líneas `mail.smtp.connectiontimeout`, `timeout` y `writetimeout` cortan a los 5 segundos.

## Mailpit en desarrollo

Mailpit es un servidor SMTP que no manda nada hacia afuera: atrapa cada correo y lo muestra en una página web. En `docker-compose.yml`:

```yaml
mail:
  image: axllent/mailpit:v1.34.1
  ports:
    - "127.0.0.1:1025:1025"   # SMTP, donde la API manda
    - "127.0.0.1:8025:8025"   # la bandeja en el navegador
```

Con `docker compose up -d` y la API en el perfil dev, cada código que pidas aparece en http://localhost:8025. La pestaña HTML Check dice qué tan bien se vería el correo en Gmail, Outlook y otros programas.

## GreenMail en las pruebas

`EmailLoginIntegrationTest` arranca la API completa con `pedidos.mail.enabled=true` y la manda a GreenMail, un servidor SMTP escrito en Java que vive dentro de la prueba:

```java
@RegisterExtension
static final GreenMailExtension greenMail = new GreenMailExtension(ServerSetupTest.SMTP);
```

`@RegisterExtension` es la forma de JUnit 5 de conectar una extensión que necesita configuración. Esta arranca un GreenMail limpio en el puerto 3025 antes de cada prueba y lo apaga después. La prueba pide un código, lee el correo con `greenMail.getReceivedMessages()`, saca el código del asunto y entra con él. La otra prueba apaga GreenMail, revisa el 503 y que no quedó código guardado.

A diferencia de un mock, aquí el correo viaja de verdad por SMTP. Si una línea de `spring.mail.*` estuviera mal escrita, la prueba fallaría.

## Pasar a producción con Gmail

1. Crear una cuenta de Gmail solo para la app y activarle la verificación en dos pasos.
2. En https://myaccount.google.com/apppasswords, crear una contraseña de aplicación. Es una contraseña de 16 letras que solo sirve para SMTP y se puede borrar sin tocar la cuenta.
3. Poner en el `.env` del servidor las líneas comentadas de `.env.example`, con esa contraseña en `MAIL_PASSWORD`.

La contraseña nunca va al repositorio. Gmail aguanta alrededor de 500 correos al día; si algún día no alcanza, basta con cambiar las variables a otro proveedor SMTP.

## Conceptos de Java y Spring que aparecieron

- **Autoconfiguración de Spring Boot**: con el starter en el classpath y `spring.mail.host` definido, Spring crea `JavaMailSender` sin que escribamos código.
- **`@ConditionalOnProperty`**: crea un bean solo si una propiedad tiene cierto valor. Sirve para escoger una implementación de una interfaz.
- **`@ConfigurationProperties` con un record**: `CodeMailProperties` junta `pedidos.mail.enabled` y `pedidos.mail.from` en un objeto con tipos.
- **`MimeMessage` y `MimeMessageHelper`**: un correo con varias partes (texto y HTML) y codificación UTF-8.
- **Multi-catch** (`catch (MailException | MessagingException e)`): un bloque para dos tipos de excepción.
- **Rollback con `RuntimeException`**: `@Transactional` deshace los cambios cuando el método termina con una excepción no revisada.
- **Text blocks** (`"""`) y `formatted`: texto de varias líneas con valores insertados.
- **`@RegisterExtension`** de JUnit 5: una extensión con estado propio, aquí un servidor SMTP de prueba.
