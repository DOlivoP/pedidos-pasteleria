# Inicio de sesión: Spring Security, JWT y códigos de un solo uso

Esta guía explica cómo entra una persona a la app y cómo la API sabe quién hace cada petición. Los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`, sobre todo en `security/`, `config/SecurityConfig.java` y `service/AuthService.java`.

## Qué problema resuelve

En la Fase 9 la API trataba cada petición como si fuera de Ana. Cualquiera que llegara a `localhost:8080` podía leer y cambiar pedidos, y una segunda pastelería no tenía forma de entrar.

Ahora la API responde dos preguntas en cada petición:

- **Autenticación:** ¿quién eres? La persona lo demuestra con un token que recibió al escribir su código.
- **Autorización:** ¿qué puedes ver? Solo los pedidos de tu pastelería.

Las dos palabras se parecen y en las entrevistas preguntan la diferencia. Autenticar es comprobar la identidad (401 si falla). Autorizar es decidir qué puede hacer esa identidad (403 si falla, o 404 cuando no queremos ni confirmar que el recurso existe, como con los pedidos de otra pastelería).

## El recorrido completo

```
App                                  API                                   Base
 |  POST /api/auth/code               |                                     |
 |  { contact: "ana@ejemplo.com" } -> | genera 123456, guarda su hash  ---> | login_codes
 |                                    | CodeSender lo "manda" (al log)      |
 |  <- 202 { sentTo, expiresAt... }   |                                     |
 |                                    |                                     |
 |  POST /api/auth/verify             |                                     |
 |  { contact, code: "123456" }    -> | compara con el hash, borra el código|
 |                                    | firma un JWT con JWT_SECRET         |
 |  <- 200 { token, user }            |                                     |
 |                                    |                                     |
 |  GET /api/orders                   |                                     |
 |  Authorization: Bearer eyJ...   -> | Spring Security revisa la firma     |
 |                                    | JwtCurrentUserProvider lee el token |
 |                                    | OrderService filtra por shop_id --> | orders
 |  <- 200 [ ...pedidos ]             |                                     |
```

## El código de un solo uso

### Por qué un código y no una contraseña

Una pastelería pequeña comparte la contraseña por WhatsApp o la olvida. Con el código no hay nada que recordar: llega al correo o al teléfono de cada persona. La seguridad viene de que solo esa persona recibe el código, y de que el código sirve poco tiempo.

### La tabla `login_codes`

```sql
contact     VARCHAR(254) NOT NULL UNIQUE,  -- a lo más un código pendiente por contacto
code_hash   VARCHAR(100) NOT NULL,         -- nunca el código
expires_at  TIMESTAMPTZ  NOT NULL,         -- 10 minutos
resend_at   TIMESTAMPTZ  NOT NULL,         -- 30 segundos para pedir otro
attempts    INTEGER      NOT NULL,         -- al quinto fallo se borra
```

Con un código de 6 dígitos hay un millón de combinaciones. Sin límite de intentos, un programa las prueba todas en minutos. Con 5 intentos por código, la probabilidad de adivinar es de 5 en un millón, y para seguir intentando hay que pedir otro código, que se manda a la persona dueña del correo.

### Por qué se guarda el hash

Si alguien consigue una copia de la base (un respaldo olvidado, un error de configuración), con el código en texto podría entrar como cualquiera que tenga un código vigente. Con el hash no puede, porque el hash no se puede "deshacer".

`PasswordEncoder` es la interfaz de Spring para esto, y `BCryptPasswordEncoder` su implementación más usada:

```java
String hash = passwordEncoder.encode("123456");   // "$2a$10$Xk9...". Cambia cada vez.
passwordEncoder.matches("123456", hash);          // true
passwordEncoder.matches("000000", hash);          // false
```

El hash cambia en cada llamada porque BCrypt le agrega una **sal**: unos bytes al azar que se guardan dentro del mismo hash. Así, dos personas con el mismo código tienen hashes distintos. El `$10$` es el costo: BCrypt repite su cálculo 2^10 veces para que cada intento tarde unos 100 ms. Para quien entra una vez no se nota, y para quien quiere probar millones de combinaciones es un muro.

Ojo: para un código de 6 dígitos, el hash ayuda poco si alguien ya tiene la base, porque probar un millón de combinaciones contra un hash sigue siendo posible. Lo que de verdad protege es que el código vence a los 10 minutos.

### Números al azar de verdad

```java
private final SecureRandom random = new SecureRandom();
```

`java.util.Random` genera números que parecen al azar, pero si ves algunos puedes predecir los siguientes. `SecureRandom` usa la fuente de azar del sistema operativo. Para todo lo que tenga que ver con seguridad (códigos, tokens, llaves) se usa `SecureRandom`.

### La trampa de `@Transactional` y `noRollbackFor`

Este es el error más interesante de la fase. La primera versión de `verify` era así:

```java
@Transactional
public AuthResponse verify(VerifyRequest request) {
    LoginCode pending = codes.findByContact(...);
    if (!passwordEncoder.matches(typed, pending.getCodeHash())) {
        pending.failAttempt();                              // attempts pasa de 0 a 1
        throw new InvalidRequestException(WRONG_CODE);      // y aquí...
    }
    ...
}
```

Cuando un método `@Transactional` lanza una `RuntimeException`, Spring hace **rollback**: deshace todo lo que pasó en la transacción. Eso incluye el `attempts = 1`. En la base el contador se queda en 0 para siempre, y el límite de 5 intentos no sirve.

La solución:

```java
@Transactional(noRollbackFor = InvalidRequestException.class)
```

le dice a Spring: "si sale esta excepción, guarda los cambios de todos modos (commit) y después deja que la excepción siga". La respuesta es un 400, pero el intento queda guardado.

¿Cómo sabemos que funciona? `AuthApiIntegrationTest.elIntentoFallidoSeGuardaAunqueLaRespuestaSeaError` manda un código equivocado contra PostgreSQL de verdad y revisa que `attempts` sea 1. Al quitar `noRollbackFor`, la prueba falla con "expected: 1 but was: 0". Una prueba unitaria con Mockito no lo hubiera visto, porque ahí no hay transacción.

### Reemplazar la fila en lugar de borrarla

Al pedir un código nuevo, `LoginCode.renew()` reutiliza la fila existente. Borrar la vieja e insertar una nueva parece más limpio, pero Hibernate, al hacer flush, ejecuta los `INSERT` antes que los `DELETE`. El `INSERT` chocaría con la restricción `UNIQUE (contact)` porque la fila vieja todavía no se borró.

## El JWT

### Qué es

JWT (JSON Web Token) es un texto con tres partes separadas por puntos:

```
eyJhbGciOiJIUzI1NiJ9 . eyJzdWIiOiI3YzE...In0 . 5mQx8Lw...
      header                  claims              firma
```

Las dos primeras son JSON en Base64. Si pegas un token en jwt.io (solo uno de prueba, nunca uno real), ves algo así:

```json
{ "alg": "HS256" }
{
  "iss": "pedidos-automaticos",
  "sub": "7c1e...",          // id de la persona
  "shop": "a93f...",         // id de su pastelería
  "iat": 1797040800,         // cuándo se creó
  "exp": 1799632800          // cuándo vence (30 días después)
}
```

Base64 **no es cifrado**: cualquiera puede leer los claims. Por eso el token lleva ids y nada secreto.

La tercera parte, la firma, es lo importante. Es un HMAC-SHA256 del header y los claims calculado con `JWT_SECRET`. Si alguien cambia `shop` por el id de otra pastelería, la firma ya no coincide, y como no tiene la llave no puede calcular una nueva.

### HS256: una sola llave

HS256 usa la misma llave para firmar y para revisar. Funciona porque la API hace las dos cosas. Si otros servicios tuvieran que revisar tokens sin poder crearlos, se usaría RS256: el servidor firma con una llave privada y los demás revisan con una pública.

La llave necesita al menos 256 bits (32 bytes). `SecurityConfig.jwtKey` lo revisa al arrancar y se niega a seguir si falta o es corta. Es mejor que la API no arranque a que arranque con una llave débil.

### Crear el token

```java
JwtClaimsSet claims = JwtClaimsSet.builder()
        .issuer(ISSUER)
        .subject(user.getId().toString())
        .claim(SHOP_CLAIM, user.getShop().getId().toString())
        .issuedAt(now)
        .expiresAt(now.plus(properties.tokenTtl()))
        .build();
JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
```

`JwtEncoder` es una interfaz de Spring Security. `NimbusJwtEncoder` la implementa con la librería Nimbus, que es la que usa Spring por dentro. No escribimos nada de criptografía.

### Por qué JWT y no una sesión

Con una sesión clásica, el servidor guarda "la sesión 8f3a es de Ana" en memoria o en la base, y el navegador manda `8f3a` en una cookie. Cada petición consulta esa tabla.

Con JWT, el token **es** la sesión. La API no guarda nada: revisa la firma y lee los claims. Por eso se dice que es *stateless* (sin estado). Si mañana corren tres copias de la API detrás de un balanceador, cualquiera puede atender cualquier petición.

El costo: un JWT no se puede "apagar". Cerrar sesión en la app solo borra el token del navegador. Si alguien copió el token, le sirve hasta que venza. Con 30 días es un riesgo aceptado para esta app; la decisión 16 lo explica.

## Spring Security

### La cadena de filtros

Spring Security es una serie de filtros que corren **antes** del `DispatcherServlet`, o sea, antes de cualquier controlador:

```
Petición -> [filtro de CORS] -> [filtro de CSRF] -> [BearerTokenAuthenticationFilter]
         -> [AuthorizationFilter] -> DispatcherServlet -> OrderController
```

`BearerTokenAuthenticationFilter` busca el header `Authorization: Bearer ...`. Si lo encuentra, `JwtDecoder` revisa la firma y el vencimiento, y deja un `JwtAuthenticationToken` en el `SecurityContext`. `AuthorizationFilter` aplica las reglas de `SecurityConfig`: si la ruta pide autenticación y no hay nadie en el contexto, corta la petición con 401.

### `SecurityConfig`

```java
http
    .csrf(AbstractHttpConfigurer::disable)
    .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
    .authorizeHttpRequests(auth -> auth
            .requestMatchers(PUBLIC_PATHS).permitAll()
            .anyRequest().authenticated())
    .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()).authenticationEntryPoint(entryPoint));
```

Línea por línea:

- **`csrf(disable)`**: CSRF es un ataque en el que otra página hace que tu navegador mande una petición a nuestra API. Funciona porque el navegador agrega las cookies solo. Nuestro token va en un header que la app agrega a mano, y otra página no puede hacer que el navegador lo ponga. Sin cookies de sesión, CSRF no aplica.
- **`STATELESS`**: Spring no crea `HttpSession`. Cada petición se autentica sola con su token.
- **`permitAll` / `authenticated`**: las reglas se leen en orden. Entrar, crear cuenta, salud y Swagger están abiertos; todo lo demás pide token. Es más seguro listar lo abierto que lo cerrado: un endpoint nuevo queda protegido aunque alguien olvide agregarlo aquí.
- **`oauth2ResourceServer().jwt()`**: activa `BearerTokenAuthenticationFilter`. Spring busca un bean `JwtDecoder`, que definimos abajo con la misma llave.

### Por qué un `AuthenticationEntryPoint` propio

El 401 sucede en un filtro, antes del controlador. `GlobalExceptionHandler` (`@RestControllerAdvice`) solo atrapa excepciones de los controladores, así que nunca se entera. Sin `ProblemAuthenticationEntryPoint`, la app recibiría un 401 sin cuerpo y mostraría el mensaje genérico. Con él, la respuesta es el mismo `ProblemDetail` de siempre:

```json
{"type":"about:blank","title":"Sin sesión","status":401,"detail":"Tu sesión terminó. Entra de nuevo."}
```

### El `SecurityContext` y `JwtCurrentUserProvider`

```java
Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
if (authentication instanceof JwtAuthenticationToken token) {
    Jwt jwt = token.getToken();
    return new CurrentUser(UUID.fromString(jwt.getSubject()), UUID.fromString(jwt.getClaimAsString("shop")));
}
```

`SecurityContextHolder` guarda el contexto en un `ThreadLocal`: una variable que tiene un valor distinto en cada hilo. Tomcat atiende cada petición en su propio hilo, así que dos personas que piden al mismo tiempo no se mezclan. Al terminar la petición, Spring limpia el contexto.

`instanceof JwtAuthenticationToken token` es *pattern matching* de Java 16 en adelante: revisa el tipo y, si coincide, ya te da la variable convertida.

Gracias a la interfaz `CurrentUserProvider` de la Fase 9, este cambio no tocó `OrderService` ni `OrderController`. Se borró `DemoCurrentUserProvider`, se agregó esta clase y Spring inyectó la nueva.

## Configuración

### `@ConfigurationProperties`

```java
@ConfigurationProperties(prefix = "pedidos.auth")
public record AuthProperties(String jwtSecret, Duration tokenTtl, boolean exposeCode) { }
```

```properties
pedidos.auth.jwt-secret=${JWT_SECRET:}
pedidos.auth.token-ttl=30d
pedidos.auth.expose-code=false
```

Spring llena el record al arrancar. Convierte `jwt-secret` en `jwtSecret` (a esto le dice *relaxed binding*) y `"30d"` en un `Duration`. Es mejor que varios `@Value` sueltos: todo lo del login vive en un objeto con tipos, y se puede inyectar donde haga falta.

### Perfiles

`application-dev.properties` solo se lee con el perfil `dev` y cambia `expose-code` a `true`. Así el código viaja en la respuesta mientras desarrollas, y en cualquier otro ambiente no, sin tocar código.

### El secreto en las pruebas

Las pruebas no deben depender del `.env` de tu computadora. `src/test/resources/config/application.properties` trae una llave pública solo para pruebas. Spring lee `classpath:/config/application.properties` además del normal, y sus valores ganan.

### `Clock` como bean

```java
@Bean
Clock clock() { return Clock.systemUTC(); }
```

`AuthService` pide la hora con `clock.instant()` en lugar de `Instant.now()`. En las pruebas se le pasa `Clock.fixed(...)`, y probar que un código vence a los 10 minutos no obliga a esperar 10 minutos.

## Pruebas

| Prueba | Qué revisa |
|---|---|
| `ContactTest`, `SlugsTest` | Funciones puras: limpiar el contacto y armar el slug |
| `AuthServiceTest` | Las reglas del código con Mockito y un reloj fijo: intentos, vencimiento, reenvío, crear cuenta |
| `OrderControllerTest` | Con `@WithMockUser` todas las pruebas corren con sesión; con `@WithAnonymousUser`, una revisa el 401 |
| `AuthApiIntegrationTest` | De punta a punta con PostgreSQL: crear cuenta, entrar, usar el token, el 401 y el `noRollbackFor` |
| `OrderApiIntegrationTest` | Ahora cada petición lleva un JWT real de Ana, creado con `TokenService` |

`@WebMvcTest` no carga nuestras clases `@Configuration`. Sin `@Import(SecurityConfig.class)`, la prueba usaría la seguridad que trae Spring Boot por defecto (formulario de login y usuario generado), y no la de la API.

## Del lado del frontend

- `services/session.ts` guarda la sesión. `http.ts` lee el token de ahí y agrega `Authorization: Bearer ...` a cada petición.
- Al abrir la app, `getCurrentSession` pregunta a `GET /api/auth/me` si el token sigue sirviendo. Con un 401 olvida la sesión y muestra la pantalla de entrar. Si no hay conexión, conserva la sesión, para no sacar a nadie solo porque el servidor no contestó.
- Si cualquier otra petición regresa 401, los providers llaman a `expire()`, que ya existía desde la fase del login simulado.
- El token vive en `localStorage`. Si alguien lograra meter JavaScript en la página (XSS), podría leerlo. Una cookie `HttpOnly` lo evitaría, a cambio de volver a necesitar CSRF.

## Conceptos de Java y Spring que aparecieron

| Concepto | Dónde | En una línea |
|---|---|---|
| Cadena de filtros de Spring Security | `SecurityConfig` | Revisa cada petición antes de llegar al controlador |
| `SecurityFilterChain` | `SecurityConfig` | El bean que define qué rutas son públicas y cómo se autentica |
| Resource server de OAuth2 | `SecurityConfig` | Una API que recibe tokens y los revisa |
| `JwtEncoder` / `JwtDecoder` | `SecurityConfig`, `TokenService` | Firman y revisan JWT con Nimbus |
| `AuthenticationEntryPoint` | `ProblemAuthenticationEntryPoint` | Qué responder cuando falta la autenticación |
| `SecurityContextHolder` y `ThreadLocal` | `JwtCurrentUserProvider` | Dónde queda la persona autenticada de cada petición |
| `PasswordEncoder` y BCrypt | `AuthService` | Hash lento y con sal para guardar secretos |
| `SecureRandom` | `AuthService` | Números al azar impredecibles |
| `@Transactional(noRollbackFor = ...)` | `AuthService.verify` | Guardar cambios aunque el método termine con excepción |
| `@ConfigurationProperties` | `AuthProperties` | Configuración con tipos, en un record |
| `Clock` inyectado | `AuthService`, `TokenService` | La hora se puede fijar en las pruebas |
| `@WithMockUser`, `@WithAnonymousUser` | `OrderControllerTest` | Simular una sesión en pruebas web |
| `java.text.Normalizer` | `Slugs` | Separar letras y acentos para quitarlos |
