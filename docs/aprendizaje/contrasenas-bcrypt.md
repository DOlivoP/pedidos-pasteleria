# Contraseñas: BCrypt, mensajes que no delatan y límites de intentos

Esta guía explica cómo se agregó la contraseña como otra forma de entrar. Los archivos, en `backend/src/main/`:

- `resources/db/migration/V14__add_user_password.sql`: la columna `password_hash`.
- `java/.../model/User.java`: `passwordHash`, `hasPassword()` y `changePassword()`.
- `java/.../service/AuthService.java`: `loginWithPassword`, `setPassword`, `consumeCode` y `checkPasswordRules`.
- `java/.../controller/AuthController.java`: las rutas `/login` y `/password`, con sus límites.
- `java/.../dto/auth/`: `PasswordLoginRequest`, `SetPasswordRequest` y el campo `hasPassword` de `SessionUser`.

## Qué problema resuelve

Hasta ahora se entraba solo con un código por correo. Funciona, pero depende de que el correo llegue: el plan gratis de Brevo tiene un límite diario, y a veces el correo tarda o cae en spam. Con contraseña, quien ya la creó entra sin esperar nada.

La contraseña es opcional. Quien no la quiera sigue entrando con código.

## Cómo se crea la contraseña

```
POST /api/auth/code      { email }                    → manda un código
POST /api/auth/password  { email, code, password }    → guarda la contraseña y regresa el JWT
```

El mismo par de pasos sirve para crearla, cambiarla y recuperarla si se olvidó. No pide la contraseña anterior porque el código ya demuestra que quien escribe tiene acceso al correo.

`verify` y `setPassword` revisan el código igual, así que esa parte se movió a un método privado, `consumeCode`. Los dos llevan `@Transactional(noRollbackFor = InvalidRequestException.class)`: un código equivocado suma un intento fallido, y ese intento tiene que guardarse aunque la respuesta sea un error (está explicado en la guía `seguridad-jwt.md`).

En `setPassword`, las reglas de la contraseña se revisan antes que el código. Si la contraseña es muy corta, la persona recibe el error y el código sigue vivo para intentar con otra.

## BCrypt por dentro

Nunca se guarda la contraseña, solo su hash. Un hash es una función de un solo sentido: de la contraseña se saca el hash, pero del hash no se puede sacar la contraseña.

```java
user.changePassword(passwordEncoder.encode(request.password()));
```

`PasswordEncoder` es una interfaz de Spring Security, y en `SecurityConfig` el bean es un `BCryptPasswordEncoder`. Un hash de BCrypt se ve así:

```
$2a$10$N9qo8uLOickgx2ZMRZoMye IjZAgcfl7p92ldGxad68LJZdL17lhWy
 |  |  |---------------------| |------------------------------|
 |  |   sal (22 caracteres)     hash (31 caracteres)
 |  costo: 2^10 vueltas
 versión
```

(El espacio en medio es solo para leerlo; en la base va todo junto, 60 caracteres.)

- **La sal** es un valor al azar que se mezcla con la contraseña. Dos personas con la misma contraseña tienen hashes distintos, y una tabla de hashes ya calculados no sirve para adivinar.
- **El costo** dice cuántas vueltas da el algoritmo. Con 10 son 1,024. Eso hace que cada hash tarde a propósito, del orden de décimas de segundo: no se nota al entrar, pero quien robe la base y quiera probar millones de contraseñas tardaría años.

Para revisar, `passwordEncoder.matches(escrita, guardado)` lee la sal y el costo del hash guardado, calcula el hash de lo escrito con esos mismos datos y compara.

### El límite de 72 bytes

BCrypt solo usa los primeros 72 bytes de la contraseña; lo que sigue no cuenta. Dos contraseñas largas que empiezan igual darían el mismo hash. Por eso `checkPasswordRules` rechaza las de más de 72 bytes en lugar de aceptarlas en silencio.

Se cuentan bytes, no caracteres: en UTF-8 una "a" ocupa 1 byte, una "ñ" 2 y un emoji 4. La prueba usa 37 "ñ": son 37 caracteres pero 74 bytes, y se rechazan.

## Un error que no delata nada

```java
User user = users.findByEmail(email.value()).orElse(null);
String hash = user != null && user.hasPassword() ? user.getPasswordHash() : dummyHash;
boolean matches = passwordEncoder.matches(request.password(), hash);
if (user == null || !user.hasPassword() || !matches) {
    throw new UnauthorizedException(WRONG_PASSWORD);
}
```

Si el mensaje dijera "no existe ese correo", cualquiera podría usar el login para averiguar qué correos tienen cuenta. A eso se le llama enumeración de usuarios. Por eso hay un solo mensaje para los tres casos.

El mensaje no basta: también importa el tiempo. Si el correo no existe y el código respondiera enseguida, mientras que con un correo real tarda lo que tarda BCrypt, la diferencia se puede medir. `dummyHash` es el hash de un texto al azar que se calcula una vez al arrancar. Cuando no hay cuenta, se compara contra él, y las dos respuestas tardan lo mismo.

Esto tiene un límite: `POST /api/auth/code` responde 404 si el correo no tiene cuenta, y así ayuda a quien la está buscando. Esa ruta ya existía y su mensaje ayuda a quien se equivocó al escribir. El login con contraseña no agrega otra forma de averiguarlo, y tampoco dice quién tiene contraseña.

## Límites de intentos

```java
rateLimiter.check(passwordLoginsPerIp, http.getRemoteAddr());
rateLimiter.check(passwordLoginsPerEmail, request.email().trim().toLowerCase(Locale.ROOT));
```

Son las mismas cubetas de fichas de Bucket4j que ya limitaban los códigos y las solicitudes. Hay dos llaves:

- Por IP (20 por hora): frena a quien prueba muchas cuentas desde una computadora.
- Por correo (10 por hora): frena a quien prueba muchas contraseñas para una sola cuenta desde muchas IP.

Los números salen de `application.properties` (`pedidos.rate-limit.password-logins-per-ip` y `-per-email`). En las pruebas valen 10,000 para no estorbar.

## Lo que no hace

Cambiar la contraseña no cierra las sesiones abiertas. El JWT no se guarda en el servidor: es válido hasta que vence, y la API no tiene una lista de tokens que pueda borrar. Para cerrarlas habría que guardar en `users` cuándo cambió la contraseña y rechazar los tokens emitidos antes. Queda anotado como mejora.

## Conceptos que aparecieron

- **Hash con sal y costo.** Por qué no se usa SHA-256 a secas: es rapidísimo, y eso ayuda a quien quiere adivinar. BCrypt es lento a propósito.
- **Enumeración de usuarios y ataques por tiempo.** El mensaje y el tiempo de respuesta tienen que ser iguales en todos los casos de error.
- **`codePointCount` contra `length`.** En Java, `length()` cuenta unidades de UTF-16; un emoji cuenta como 2. `codePointCount` cuenta caracteres de verdad.
- **Refactorizar para reutilizar.** `consumeCode`, `findOrCreate` y `openSession` salieron de `verify` para que `setPassword` use la misma lógica sin copiarla.
- **`@Transactional(readOnly = true)`** en `loginWithPassword`, porque solo lee.
