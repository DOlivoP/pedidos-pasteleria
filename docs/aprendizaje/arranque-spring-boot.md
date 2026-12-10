# Cómo arranca una app de Spring Boot

Esta guía explica lo que pasa desde que corres `./mvnw spring-boot:run` hasta que `GET /api/health` responde. Usa el código de `backend/` como ejemplo.

## Qué problema resuelve

Una API necesita un servidor HTTP, una conexión a la base, convertir objetos a JSON y conectar las clases entre sí. Sin Spring, cada proyecto arma todo eso a mano. Spring Boot lo configura solo a partir de las dependencias del `pom.xml` y de los valores de `application.properties`.

## Maven y el `pom.xml`

Maven es para Java lo que npm es para JavaScript. El `pom.xml` es el `package.json`:

| npm | Maven |
|---|---|
| `package.json` | `pom.xml` |
| `dependencies` | `<dependencies>` |
| `node_modules/` | `~/.m2/repository/` (compartido entre proyectos) |
| `npm test` | `./mvnw test` |
| `npm run build` | `./mvnw package` (genera un `.jar` en `target/`) |

`mvnw` es el Maven Wrapper: un script que descarga la versión exacta de Maven que el proyecto necesita. Así nadie tiene que instalar Maven, igual que `npx` corre una herramienta sin instalarla.

El `<parent>` `spring-boot-starter-parent` fija las versiones de cientos de librerías que funcionan juntas. Por eso las dependencias de Spring no llevan `<version>`.

Un **starter** es un paquete que trae varias librerías para una tarea. `spring-boot-starter-webmvc` trae el servidor Tomcat, Spring MVC y Jackson (JSON).

## El punto de entrada

```java
@SpringBootApplication
public class PedidosApplication {
    public static void main(String[] args) {
        SpringApplication.run(PedidosApplication.class, args);
    }
}
```

`@SpringBootApplication` junta tres cosas:

1. **Escaneo de componentes.** Spring busca clases con `@RestController`, `@Service`, `@Repository` o `@Component` en este paquete y sus subpaquetes. Por eso todo va debajo de `com.pedidosautomaticos.api`.
2. **Configuración automática.** Spring revisa qué hay en el classpath (las librerías del `pom.xml`) y configura lo que encuentra. Si ve el driver de PostgreSQL y una URL en las propiedades, crea un `DataSource` (el pool de conexiones). Si ve Flyway, corre las migraciones. Si ve Spring MVC, levanta Tomcat en el puerto 8080.
3. **Configuración propia.** La clase también puede declarar beans con `@Bean`.

## Beans e inyección de dependencias

Un **bean** es un objeto que Spring crea y guarda. Al arrancar, Spring:

1. Encuentra `HealthController` (tiene `@RestController`) y `HealthService` (tiene `@Service`).
2. Ve que el constructor de `HealthController` pide un `HealthService`, y que el de `HealthService` pide un `JdbcTemplate`.
3. Crea primero el `JdbcTemplate` (lo da la configuración automática de JDBC), luego el `HealthService` con ese `JdbcTemplate`, y al final el `HealthController` con ese `HealthService`.

```java
@Service
public class HealthService {
    private final JdbcTemplate jdbcTemplate;

    public HealthService(JdbcTemplate jdbcTemplate) { // Spring lo pasa
        this.jdbcTemplate = jdbcTemplate;
    }
}
```

Nadie escribe `new HealthService(...)`. Eso permite cambiar una pieza sin tocar a quien la usa; en las pruebas, por ejemplo, el controlador recibe un `HealthService` falso.

Cada bean existe **una sola vez** (es un *singleton*). Todas las peticiones usan el mismo `HealthController`, así que un bean no debe guardar datos de una petición en sus campos.

En React lo más parecido es un Context: el componente pide `useOrders()` en vez de crear el store, y quien lo envuelve decide qué store recibe.

## `application.properties`

```properties
spring.config.import=optional:file:../.env[.properties]
spring.datasource.url=jdbc:postgresql://${POSTGRES_HOST:localhost}:${POSTGRES_PORT:5432}/${POSTGRES_DB:pedidos}
spring.datasource.password=${POSTGRES_PASSWORD}
```

- `spring.config.import` carga el `.env` de la raíz como si fueran propiedades. `optional:` evita un error si el archivo no existe, como en producción, donde los valores llegan como variables de entorno.
- `${POSTGRES_HOST:localhost}` usa la variable `POSTGRES_HOST`, o `localhost` si no existe. La contraseña no tiene valor por defecto, para que nunca quede escrita en el código.
- `spring.jpa.hibernate.ddl-auto=validate`: Hibernate no crea ni cambia tablas, solo revisa que coincidan con las entidades. Las tablas las crea Flyway.
- `spring.jpa.open-in-view=false`: la conexión a la base se cierra al terminar el servicio y no al terminar la respuesta HTTP.

## Una petición, de principio a fin

1. El navegador pide `GET http://localhost:8080/api/health`.
2. Tomcat recibe la conexión y se la pasa al `DispatcherServlet` de Spring MVC.
3. El `DispatcherServlet` busca qué método atiende esa ruta: `@RequestMapping("/api/health")` en la clase más `@GetMapping` en el método `health()`.
4. `health()` le pregunta a `HealthService.isDatabaseUp()`, que corre `SELECT 1` con el `JdbcTemplate`.
5. El método regresa un `ResponseEntity<HealthResponse>`: el código HTTP (200 o 503) y el cuerpo.
6. Jackson convierte el record `HealthResponse` en `{"status":"ok","database":"ok"}`.

## Los records

```java
public record HealthResponse(String status, String database) {}
```

Un record es una clase para datos que no cambian. Java genera el constructor, los métodos `status()` y `database()`, `equals`, `hashCode` y `toString`. Es ideal para los DTOs, y es una de las razones por las que el proyecto no necesita Lombok.

## La prueba

```java
@WebMvcTest(HealthController.class)
class HealthControllerTest {
    @Autowired MockMvc mockMvc;
    @MockitoBean HealthService healthService;

    @Test
    void responde503CuandoLaBaseNoContesta() throws Exception {
        given(healthService.isDatabaseUp()).willReturn(false);
        mockMvc.perform(get("/api/health"))
               .andExpect(status().isServiceUnavailable());
    }
}
```

- `@WebMvcTest` arranca solo la capa web, sin base de datos.
- `@MockitoBean` pone un `HealthService` falso en lugar del real. `given(...).willReturn(false)` decide qué responde.
- `MockMvc` manda peticiones HTTP falsas sin abrir un puerto y revisa la respuesta. `jsonPath("$.status")` lee un campo del JSON.

La prueba revisa solo lo que decide el controlador: qué código HTTP y qué cuerpo regresa según lo que diga el servicio.

## Docker Compose

`docker-compose.yml` describe los servicios que necesita el proyecto. `docker compose up -d` descarga la imagen `postgres:18-alpine` y la arranca en segundo plano con los valores de `.env`.

- `127.0.0.1:5432:5432` abre el puerto solo para esta computadora.
- El volumen `pedidos-db` guarda los datos fuera del contenedor. Si borras el contenedor, los datos siguen ahí; para borrarlos también, usa `docker compose down -v`.
- El `healthcheck` usa `pg_isready` para que Docker sepa cuándo la base ya acepta conexiones.

## Conceptos de Java y Spring que aparecieron

| Concepto | Dónde |
|---|---|
| Paquetes y escaneo de componentes | `com.pedidosautomaticos.api` y sus subpaquetes |
| Anotaciones | `@SpringBootApplication`, `@RestController`, `@Service`, `@GetMapping` |
| Beans e inyección por constructor | `HealthController` recibe `HealthService` |
| Campos `final` | Las dependencias no cambian después de crear el objeto |
| Records | `HealthResponse` |
| Excepciones verificadas y no verificadas | `DataAccessException` es no verificada: no obliga a escribir `throws` |
| `ResponseEntity` | Controla el código HTTP de la respuesta |
| Pruebas por capa | `@WebMvcTest`, `@MockitoBean`, `MockMvc` |
