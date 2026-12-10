# La API de pedidos: controladores, DTOs, validación, errores y transacciones

Esta guía sigue una petición desde que sale de la app hasta que llega a PostgreSQL. Los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`.

## Qué problema resuelve

La app ya sabía crear, editar y cobrar pedidos, pero los guardaba en el navegador: cada teléfono tenía sus propios datos. La API los guarda en un solo lugar, revisa que tengan sentido y le avisa a la app cuando dos personas cambian el mismo pedido.

## El recorrido de una petición

Cuando la app registra un pago, manda esto:

```http
POST /api/orders/2e3c.../payments
Content-Type: application/json

{ "amount": 200 }
```

Y pasa por estas piezas:

```
DispatcherServlet          recibe todas las peticiones y busca qué método las atiende
  → Jackson                convierte el JSON en un PaymentRequest
  → Bean Validation        revisa @NotNull, @Positive... (400 si falla)
  → OrderController        traduce HTTP: lee la ruta y el cuerpo, llama al servicio
  → OrderService           reglas del negocio, dentro de una transacción
  → OrderRepository        Spring Data + Hibernate
  → PostgreSQL
  ← OrderMapper            entidad → OrderResponse
  ← Jackson                OrderResponse → JSON
```

Si algo lanza una excepción en cualquier punto, `GlobalExceptionHandler` la convierte en una respuesta de error.

## REST en dos minutos

La URL dice **qué** (el recurso) y el método HTTP dice **qué hacer** con él:

| Método | Uso | Ejemplo |
|---|---|---|
| `GET` | Leer. No cambia nada | `GET /api/orders/{id}` |
| `POST` | Crear algo nuevo | `POST /api/orders`, `POST /api/orders/{id}/payments` |
| `PUT` | Reemplazar completo | `PUT /api/orders/{id}` con todo el formulario |
| `PATCH` | Cambiar una parte | `PATCH /api/orders/{id}/status` |
| `DELETE` | Borrar | Llegará con las fotos |

El código de respuesta dice cómo salió:

| Código | Significa | Aquí |
|---|---|---|
| 200 OK | Salió bien | Leer, editar, cobrar |
| 201 Created | Se creó algo | Crear un pedido, con su dirección en `Location` |
| 400 Bad Request | Los datos están mal | Falta el nombre, el pago es de más |
| 401 Unauthorized | No se sabe quién eres | Llegará con el inicio de sesión |
| 404 Not Found | No existe (o no es tuyo) | Un pedido de otra pastelería |
| 409 Conflict | Choca con el estado actual | Alguien más editó el pedido |
| 500 | Error del servidor | Un error del código |

Un detalle: `GET` y `PUT` deben ser *idempotentes*, es decir, repetirlos da el mismo resultado. `POST /payments` no lo es: dos veces son dos pagos.

## El controlador

```java
@RestController
@RequestMapping("/api/orders")
public class OrderController {

    @PostMapping("/{id}/payments")
    public OrderResponse addPayment(@PathVariable UUID id, @Valid @RequestBody PaymentRequest request) {
        return orders.addPayment(id, request);
    }
}
```

- `@RestController`: lo que regresan los métodos se convierte en JSON.
- `@PathVariable`: toma `{id}` de la URL. Spring lo convierte a `UUID`; si no se puede ("abc"), responde 400.
- `@RequestBody`: el cuerpo de la petición, convertido por Jackson.
- `@Valid`: revisa las reglas de Bean Validation antes de entrar al método.
- `@RequestParam`: los parámetros después del `?`, como `from` y `to` en la lista.

El controlador no tiene reglas. Si mañana la misma operación se llamara desde otro lado (una tarea programada, otro endpoint), las reglas estarían en el servicio y no habría que copiarlas.

## Inyección de dependencias

```java
@Service
public class OrderService {

    public OrderService(OrderRepository orders, ShopRepository shops, UserRepository users,
                        CurrentUserProvider currentUser, OrderMapper mapper) { ... }
}
```

Nadie escribe `new OrderService(...)`. Al arrancar, Spring:

1. Busca las clases con `@Component`, `@Service`, `@RestController`, `@Repository` (y los repositorios de Spring Data).
2. Crea un objeto de cada una, llamado *bean*.
3. Cuando un constructor pide un `OrderRepository`, le pasa el bean que ya creó.

Con un solo constructor no hace falta `@Autowired`. La inyección por constructor permite que los campos sean `final` y que en las pruebas pases objetos falsos a mano, como hace `OrderServiceTest`.

### Depender de una interfaz

`OrderService` pide un `CurrentUserProvider`, que es una interfaz. Hoy el único bean que la implementa es `DemoCurrentUserProvider`:

```java
@Component
public class DemoCurrentUserProvider implements CurrentUserProvider {
    public CurrentUser get() { /* busca a Ana */ }
}
```

En la Fase 10 esa clase se borra y se agrega otra que lee el JWT. `OrderService` no cambia, porque nunca supo cuál de las dos recibía.

### `@Value` y `@Profile`

- `@Value("${pedidos.demo-user-email}")` inyecta un valor de `application.properties`.
- `@Profile("dev")` en `DevDataSeeder` hace que Spring solo cree esa clase con el perfil `dev` activo. `./mvnw spring-boot:run` lo activa (está en el `pom.xml`); las pruebas y producción no.

## DTOs con records

```java
public record PaymentRequest(
        @NotNull @Positive @Digits(integer = 8, fraction = 2) BigDecimal amount) {
}
```

Un `record` es una clase de solo datos: Java escribe el constructor, `amount()`, `equals`, `hashCode` y `toString`, y los campos no se pueden cambiar. Es justo lo que necesita un DTO: llevar datos de un lado a otro.

### Productos: `sealed interface` y Jackson

En TypeScript un producto es `Cake | Cupcake | IndividualCake`, y el campo `kind` dice cuál es. En Java:

```java
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = CakeDto.class, name = "cake"),
    @JsonSubTypes.Type(value = CupcakeDto.class, name = "cupcake"),
    @JsonSubTypes.Type(value = IndividualDto.class, name = "individual")
})
public sealed interface OrderItemDto permits CakeDto, CupcakeDto, IndividualDto { }
```

- Al leer, Jackson mira `"kind": "cake"` y crea un `CakeDto`. Un `kind` desconocido es un error de formato (400).
- Al escribir, agrega `"kind"` al JSON.
- `sealed ... permits` dice que solo esos tres records pueden implementar la interfaz.

Eso último sirve en el mapeador:

```java
return switch (dto) {
    case CakeDto cake -> new CakeItem(cake.people(), ...);
    case CupcakeDto c -> new CupcakeItem(c.quantity(), ...);
    case IndividualDto i -> new IndividualItem(i.quantity(), ...);
};
```

Es un `switch` con *patrones*: revisa el tipo y, en el mismo paso, le pone nombre (`cake`) para usar sus campos. Como la interfaz es `sealed`, el compilador sabe que esos son todos los casos. Si un día se agrega un cuarto producto, este código deja de compilar hasta que alguien lo agregue aquí. Del lado de las entidades (`OrderItem`) no hay `sealed`, y por eso ese `switch` sí necesita `default`.

### Por qué no regresar las entidades

- La entidad `User` tiene correo y teléfono; `UserSummary` solo id y nombre.
- Las relaciones `LAZY` fuera de la transacción fallan al convertirse en JSON.
- Cambiar una columna rompería la app.
- La entidad protege sus reglas con métodos (`addPayment`); un DTO solo lleva datos.

`OrderMapper` es el único lugar que conoce las dos formas.

## Bean Validation

```java
public record CustomerDto(
        @NotBlank(message = "Falta el nombre del cliente.") @Size(max = 120) String name,
        @NotNull(message = "Falta el teléfono del cliente.") @Size(max = 20) String phone,
        ...
```

| Anotación | Rechaza |
|---|---|
| `@NotNull` | `null` (el campo no viene) |
| `@NotBlank` | `null`, `""` y `"   "` |
| `@NotEmpty` | Listas vacías |
| `@Positive` / `@PositiveOrZero` | Números ≤ 0 / < 0 |
| `@Size(max = 120)` | Textos o listas más largos |
| `@Digits(integer = 8, fraction = 2)` | Más de 8 dígitos o más de 2 decimales |
| `@Valid` | No rechaza nada: pide revisar también las reglas del objeto de adentro |

`@Valid` hace falta en cada nivel: en el controlador para el cuerpo, en `customer` para revisar `CustomerDto` y en `List<@Valid TierDto>` para cada piso.

Un caso real de esta fase: el teléfono, el sabor y el relleno empezaron con `@NotBlank`. La app deja "Sin relleno", que manda `""`, y la API lo rechazaba. Las pruebas no lo vieron porque todas usaban un relleno. Lo encontró la prueba en el navegador, y ahora esos campos llevan `@NotNull`: pueden ir vacíos, pero tienen que venir.

### ¿Validar en el DTO o en el servicio?

- **En el DTO**, lo que se puede revisar con el dato solo: que exista, su tamaño, que sea positivo.
- **En el servicio**, lo que depende de otros datos o de lo guardado: "el pago no puede pasar de lo que falta" necesita leer el pedido.

## Manejo de errores

```java
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    @ExceptionHandler(NotFoundException.class)
    ProblemDetail notFound(NotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "No encontrado", e.getMessage());
    }
}
```

El servicio solo lanza la excepción:

```java
throw new NotFoundException("No encontramos ese pedido.");
```

Y Spring busca un método `@ExceptionHandler` para ese tipo. Si hay varios que sirven, gana el más específico: `NotFoundException` antes que `Exception`. Así ningún controlador necesita `try/catch` y todos los errores salen con la misma forma:

```json
{ "status": 404, "title": "No encontrado", "detail": "No encontramos ese pedido." }
```

`ProblemDetail` es el formato estándar RFC 9457, ya incluido en Spring. `ResponseEntityExceptionHandler` resuelve los errores propios de Spring MVC (ruta que no existe, método no permitido, JSON mal escrito). Aquí se sobrescriben cuatro de sus métodos para poner los mensajes en español.

El último manejador atrapa cualquier otra excepción: la guarda completa en el log y a la app solo le dice "Algo salió mal". Los detalles internos, como consultas SQL o nombres de clases, no deben salir de la API.

## Transacciones

```java
@Service
@Transactional
public class OrderService {

    @Transactional(readOnly = true)
    public OrderResponse find(UUID id) { ... }
}
```

Una transacción agrupa varias operaciones de la base: o se guardan todas, o ninguna. Crear un pedido inserta en `orders`, `order_items`, `cake_tiers`, `order_extras` y `payments`. Si la última falla, las demás se deshacen.

### Cómo funciona por dentro

Spring no te da el `OrderService` original. Te da un **proxy**, un objeto que lo envuelve:

```
controlador → proxy de OrderService → OrderService real
                │
                ├─ antes: abre la transacción
                └─ después: commit, o rollback si hubo una RuntimeException
```

Tres consecuencias:

- **Rollback solo con excepciones no comprobadas.** `RuntimeException` deshace la transacción; una excepción comprobada (como `IOException`), no, a menos que lo pidas con `rollbackFor`. Por eso las excepciones del proyecto heredan de `RuntimeException`.
- **Llamarse a sí mismo no pasa por el proxy.** Si un método de `OrderService` llama a otro método `@Transactional` de la misma clase, la anotación del segundo se ignora, porque la llamada no sale del objeto.
- **La transacción dura lo que dura el método.** Con `open-in-view=false`, al salir del servicio la sesión de Hibernate se cierra. Por eso el mapeo a DTO se hace *dentro* del servicio: después ya no se podrían leer las relaciones `LAZY`.

`readOnly = true` le dice a Hibernate que no revise cambios al terminar, y PostgreSQL puede optimizar la lectura.

### `saveAndFlush` y la versión

Hibernate no escribe en la base en cada cambio: espera al final de la transacción (*flush*). Pero la respuesta se arma antes de que termine el método. Con `save` solo, la respuesta llevaría la versión vieja, y la siguiente edición de la app chocaría consigo misma. `saveAndFlush` escribe en ese momento, Hibernate sube la versión y la respuesta lleva la nueva.

### Dos capas contra ediciones que chocan

1. **La versión que manda la app.** `PUT` trae `version`. Si no es la de la base, el servicio lanza `ConflictException` → 409. Esto cubre el caso común: abriste el formulario hace diez minutos y otra persona ya guardó.
2. **`@Version` de Hibernate.** Si dos peticiones leen la misma versión casi al mismo tiempo, las dos pasan la revisión 1. Pero al escribir, solo una encuentra `WHERE version = 3`; la otra recibe `ObjectOptimisticLockingFailureException`, que el manejador también convierte en 409.

## El problema N+1

Leer 50 pedidos y después, para cada uno, sus productos y pagos, serían 1 + 50 + 50 consultas. En `application.properties`:

```properties
spring.jpa.properties.hibernate.default_batch_fetch_size=50
```

Con eso Hibernate trae los productos de hasta 50 pedidos en una sola consulta (`WHERE order_id IN (...)`). La lista queda en unas pocas consultas, sin importar cuántos pedidos haya.

## Pruebas

| Prueba | Qué arranca | Qué revisa |
|---|---|---|
| `OrderServiceTest` | Nada de Spring. Mockito para los repositorios | Las reglas: anticipo, precio, pagos, versión |
| `OrderControllerTest` (`@WebMvcTest`) | Solo la capa web; el servicio es un `@MockitoBean` | JSON, validación, códigos y mensajes de error |
| `OrderApiIntegrationTest` (`@SpringBootTest`) | Todo, con PostgreSQL en Docker | El recorrido completo, el 409 y que no se vean pedidos de otra pastelería |

Son de más rápida a más lenta: las primeras tardan milisegundos y prueban muchos casos; la última tarda segundos y prueba que las piezas encajan.

Mockito avisa si una prueba prepara una respuesta que nadie usa (`UnnecessaryStubbing`). En `OrderServiceTest`, `currentUser.get()` se prepara con `lenient()` porque algunas reglas rechazan los datos antes de preguntar por el usuario.

## Del lado del frontend

- `src/services/http.ts` hace el `fetch` y convierte un `ProblemDetail` en `ServiceError`: 400 → `invalid`, 404 → `not-found`, 409 → `conflict`. El `detail` es el mensaje que ve la persona.
- `ordersService.ts` revisa `VITE_API_URL`: con ella usa `api/ordersApi.ts`; sin ella, el modo muestra. El modo muestra también sube la versión y responde `conflict`, para que los dos se comporten igual.
- En desarrollo, Vite manda `/api` a `localhost:8080` (`server.proxy` en `vite.config.ts`). Para el navegador, la app y la API están en el mismo origen y no hace falta configurar **CORS**, la regla del navegador que bloquea peticiones a otro dominio si el servidor no las permite. En producción habrá que decidir si van en el mismo dominio o configurar CORS en Spring.

## Conceptos de Java y Spring que aparecieron

| Concepto | Dónde |
|---|---|
| Records | Todos los DTOs |
| `sealed interface` y `permits` | `OrderItemDto`, `DeliveryDto` |
| `switch` con patrones | `OrderMapper.toItem`, `toDelivery` |
| Genéricos (`<E extends Enum<E>>`) | `ApiEnums.fromApi` |
| Interfaces implementadas por records | `OrderFields` |
| Excepciones no comprobadas | `NotFoundException` y las demás |
| Inyección por constructor | `OrderService`, `OrderController` |
| `@Value`, `@Profile` | `DemoCurrentUserProvider`, `DevDataSeeder` |
| `ApplicationRunner` | `DevDataSeeder` |
| Proxies y `@Transactional` | `OrderService` |
| `ResponseEntity` y `Location` | `OrderController.create` |
| `NumberFormat` con `Locale` | Los montos en los mensajes ("$450.00") |
| Logging con SLF4J | `GlobalExceptionHandler`, `DevDataSeeder` |
