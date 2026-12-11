# Publicar la API: Docker, perfiles y CORS

Esta guía explica qué cambió en el código para que la API corra fuera de tu computadora. Los pasos para crear las cuentas están en `docs/despliegue.md`. Los archivos son `backend/Dockerfile`, `backend/src/main/resources/application-prod.properties`, `config/SecurityConfig.java`, `service/PhotoCleanupJob.java` y, en la app, `services/serverWait.ts` y `components/ServerWakingNotice.tsx`.

## Qué problema resuelve

En tu computadora, la API corre con `./mvnw spring-boot:run`, lee tu `.env`, habla con los contenedores de Docker Compose y la app la llama por el proxy de Vite. En el hosting no hay nada de eso: hay una máquina con 512 MB, variables de entorno en un panel, servicios en otros dominios y un proxy delante. Cada diferencia pide un ajuste.

## Docker: la API como imagen

Una imagen de Docker es un paquete con todo lo que el programa necesita para correr: el sistema base, Java y el jar. Render la construye con el `Dockerfile` y la corre igual que en cualquier otra máquina.

### Dos etapas

```dockerfile
FROM eclipse-temurin:21-jdk AS build
...
RUN ./mvnw -B -q package -DskipTests

FROM eclipse-temurin:21-jre
COPY --from=build /app/target/api-*.jar app.jar
```

La primera etapa tiene el JDK, que trae el compilador. La segunda solo tiene el JRE, que basta para correr. Docker tira la primera al terminar y la imagen final solo lleva lo de la segunda. Es más chica y tiene menos programas que un atacante podría aprovechar.

### El orden de los `COPY`

```dockerfile
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw -B -q dependency:go-offline
COPY src src
```

Docker guarda en caché el resultado de cada instrucción y lo reutiliza si nada de lo que entró cambió. Como el `pom.xml` se copia antes que el código, cambiar una clase no vuelve a descargar las dependencias. Si copiáramos todo junto, cualquier cambio las descargaría de nuevo.

### Un usuario sin permisos

```dockerfile
RUN useradd --system --uid 1001 api
USER api
```

Por defecto, un contenedor corre como `root`. Si alguien encontrara una falla en la API, tendría permisos de administrador dentro del contenedor. Con un usuario normal, no.

### La JVM en 512 MB

```dockerfile
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Xss512k"
```

- **MaxRAMPercentage=70.** El heap, donde viven los objetos, puede usar hasta el 70 % de la memoria del contenedor. El resto lo necesitan el código compilado, los hilos y la propia JVM. Si el proceso pasa de 512 MB, el sistema lo mata sin avisar.
- **UseSerialGC.** El recolector de basura más simple. Los otros usan varios hilos y más memoria para pausar menos, algo que en una máquina de 0.1 CPU no sirve.
- **TieredStopAtLevel=1.** La JVM compila el código en caliente en varios niveles; el último optimiza mucho pero tarda. Quedarse en el primero hace que la API arranque antes, que es lo que importa cuando despierta.
- **Xss512k.** Cada hilo reserva su pila; 512 KB en lugar de 1 MB ahorra memoria con decenas de hilos.

`JAVA_TOOL_OPTIONS` es una variable que la JVM lee sola al arrancar; por eso el log dice "Picked up JAVA_TOOL_OPTIONS".

Con `docker run --memory=512m --cpus=0.1`, los límites de Render, la API arrancó en 64 segundos y usó 258 MB.

## Perfiles de Spring

Un perfil es un nombre que activa un archivo de configuración extra. Spring lee siempre `application.properties` y, encima, `application-<perfil>.properties`. Lo de encima gana.

| Perfil | Cómo se activa | Para qué |
|---|---|---|
| (ninguno) | Pruebas | Valores por defecto y los de `src/test/resources` |
| `dev` | `./mvnw spring-boot:run` (lo dice el `pom.xml`) | Datos de ejemplo, código en la respuesta, correo a Mailpit |
| `prod` | `ENV SPRING_PROFILES_ACTIVE=prod` en el Dockerfile | Todo lo de abajo |

En `application-prod.properties`:

- `server.port=${PORT:8080}`: Render dice en qué puerto escuchar con la variable `PORT`.
- `spring.datasource.url=...?sslmode=require`: Neon solo acepta conexiones cifradas.
- `spring.datasource.hikari.maximum-pool-size=5`: HikariCP es el pool de conexiones. Abrir una conexión a PostgreSQL tarda, así que el pool las abre una vez y las presta. El plan gratis de Neon limita las conexiones, y 5 sobran para una pastelería.
- `pedidos.cors.allowed-origins=${CORS_ALLOWED_ORIGINS}`: sin valor por defecto a propósito. Si falta la variable, la API no arranca y el log dice cuál es, en lugar de arrancar con una configuración insegura.

Las variables de entorno ganan sobre los archivos. Por eso, para probar la imagen en local, bastó con `-e SPRING_DATASOURCE_URL=...` para apuntar a la base de Docker Compose sin SSL.

## CORS

El navegador aplica la regla del mismo origen: el JavaScript de una página solo puede leer respuestas de su propio origen (esquema, dominio y puerto). La app vive en `https://algo.pages.dev` y la API en `https://algo.onrender.com`: son orígenes distintos.

CORS (Cross-Origin Resource Sharing) es la forma en que un servidor dice "esta otra página sí puede leerme". Para una petición con `Authorization` o con JSON, el navegador manda antes una petición `OPTIONS`, el preflight:

```
OPTIONS /api/auth/code
Origin: https://algo.pages.dev
Access-Control-Request-Method: POST
```

Si la API responde con `Access-Control-Allow-Origin: https://algo.pages.dev`, el navegador manda la petición de verdad. Si no, la bloquea y en la consola aparece un error de CORS.

En `SecurityConfig`:

```java
.cors(Customizer.withDefaults())

@Bean
CorsConfigurationSource corsConfigurationSource(@Value("${pedidos.cors.allowed-origins:}") List<String> allowedOrigins) {
    CorsConfiguration config = new CorsConfiguration();
    config.setAllowedOrigins(...);
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
    config.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    config.setMaxAge(Duration.ofHours(1));
    ...
}
```

- `.cors(...)` agrega el filtro de CORS a la cadena de Spring Security, antes de revisar el token. Si no, el preflight, que no lleva token, recibiría un 401.
- `Customizer.withDefaults()` busca un bean `CorsConfigurationSource` y lo usa.
- `@Value("${...:}")` inyecta una propiedad. Spring convierte `a,b` en una lista. Con `:` y nada después, el valor por defecto es vacío: en desarrollo no se permite ningún otro origen.
- `setMaxAge` deja que el navegador recuerde la respuesta del preflight una hora.

En la prueba local, el preflight desde la app recibió 200 con los headers, y desde otro sitio, 403.

## El proxy de Render y la IP del cliente

Render pone un proxy entre internet y la API. Para Tomcat, todas las peticiones vienen de la IP del proxy, y el límite por hora contaría a todos los clientes como uno solo. El proxy agrega el header `X-Forwarded-For` con la IP real.

`server.forward-headers-strategy=native` activa `RemoteIpValve` de Tomcat. Esta lee `X-Forwarded-For` de derecha a izquierda y solo le cree si la conexión viene de una IP interna (10.x, 192.168.x, etc.), que es donde vive el proxy. Un cliente puede mandar un `X-Forwarded-For` falso, pero su valor queda a la izquierda, detrás de lo que agrega el proxy, y no se usa. Después de publicar hay que comprobar que el proxy de Render cae en esas IPs (ver `docs/despliegue.md`).

## Tareas programadas y un servidor que duerme

`@Scheduled(cron = "0 30 3 * * *")` necesita que el proceso esté vivo a las 3:30. En Render gratis casi nunca lo está. Por eso el mismo método también escucha un evento:

```java
@Scheduled(cron = "0 30 3 * * *", zone = "America/Mexico_City")
@EventListener(ApplicationReadyEvent.class)
void deleteUnusedPhotos() { ... }
```

Spring publica eventos durante el arranque. `ApplicationReadyEvent` sale cuando todo está listo para recibir peticiones. `@EventListener` hace que Spring llame al método cuando sale ese evento. Como la API despierta al menos una vez al día con la primera visita, la limpieza corre a diario.

## La app mientras la API despierta

Mientras la API arranca, la primera petición se queda esperando. Render dice que a los navegadores les muestra una página de carga; si esa página le llegara a un `fetch` de la app en lugar de JSON, `apiRequest` lo nota por el header `Content-Type` y muestra "El servidor todavía está despertando". Cuál de los dos casos pasa se comprueba al publicar. Para la espera normal, `serverWait.ts` mide cada petición:

```ts
export async function trackServerWait<T>(request: Promise<T>): Promise<T> {
  let slow = false
  const timer = setTimeout(() => { slow = true; setSlowCount(slowCount + 1) }, SLOW_AFTER_MS)
  try {
    return await request
  } finally {
    clearTimeout(timer)
    if (slow) setSlowCount(slowCount - 1)
  }
}
```

Si pasan 4 segundos sin respuesta, la petición cuenta como lenta hasta que termina, bien o mal (`finally`). Un contador, en lugar de un sí o no, deja el aviso puesto mientras quede alguna petición lenta.

`ServerWakingNotice` lee ese valor con `useSyncExternalStore`, el hook de React para conectarse a un dato que vive fuera de React. Le pasas cómo suscribirse y cómo leer el valor, y React vuelve a pintar cuando cambia.

Para probarlo en local, pausé el contenedor con `docker pause`: las peticiones se quedan esperando como en Render, el aviso apareció, y al hacer `docker unpause` se quitó y cargó la pastelería.

## Conceptos que aparecieron

- **Imagen y contenedor**: la imagen es el paquete; el contenedor es una imagen corriendo.
- **Build de varias etapas** (`FROM ... AS build`, `COPY --from=build`): compilar en una imagen y correr en otra más chica.
- **Caché de capas de Docker**: cada instrucción es una capa que se reutiliza si no cambió lo que entró.
- **Perfiles de Spring** (`application-prod.properties`, `SPRING_PROFILES_ACTIVE`): configuración por ambiente.
- **Precedencia de la configuración**: variables de entorno sobre archivos, perfil sobre base.
- **Pool de conexiones** (HikariCP): conexiones abiertas una vez y prestadas.
- **CORS y preflight**: el permiso que da el servidor para que otro origen lo lea desde el navegador.
- **Proxy inverso y `X-Forwarded-For`**: cómo llega la IP real del cliente.
- **`@EventListener` y `ApplicationReadyEvent`**: correr código cuando la aplicación terminó de arrancar.
- **Heap, recolector de basura y compilación JIT**: lo que se ajusta para que la JVM quepa en poca memoria.
