# Servidor MCP: herramientas para un asistente de IA, con Spring AI y una llave de conexión

## Qué problema resuelve

El admin de una pastelería ya usa Claude, o algún otro asistente, para otras cosas. Con el servidor MCP le puede preguntar "¿qué entrego el sábado?" o pegarle un chat de WhatsApp y pedirle "crea este pedido". El asistente llama a la API de la pastelería y contesta con sus datos reales.

La pastelería no paga nada extra. El modelo de lenguaje lo pone el cliente que se conecta, con la cuenta del admin. La API solo responde a las llamadas de herramientas, como responde a la app.

## Qué es MCP

MCP (Model Context Protocol) es un protocolo abierto para que un cliente de IA descubra y use herramientas de un servidor. Por debajo es JSON-RPC: mensajes JSON con un `method` y un `id`.

Una conversación típica entre Claude y nuestra API:

1. `initialize`: el cliente se presenta y el servidor responde su nombre, versión e instrucciones.
2. `tools/list`: el servidor regresa las herramientas, cada una con su nombre, descripción y el esquema JSON de sus parámetros.
3. El admin escribe "¿quién me debe dinero?". El modelo lee las descripciones y decide llamar `pending_payments`.
4. `tools/call` con `{"name": "pending_payments", "arguments": {}}`. El servidor corre la herramienta y regresa el resultado como texto.
5. El modelo lee el resultado y le contesta al admin con sus palabras.

El modelo nunca toca la base. Solo puede hacer lo que permiten las herramientas de `BakeryTools`.

### MCP o tool use

Con tool use (la API de mensajes de Anthropic), tu código define las herramientas, llama al modelo y corre el ciclo: el modelo pide una herramienta, tú la ejecutas y le mandas el resultado. Tú pagas cada llamada al modelo.

Con MCP, tu código solo publica las herramientas. El ciclo lo corre el cliente (Claude), con su propio modelo. Por eso este servidor no cuesta nada, y por eso el mismo servidor sirve para cualquier cliente que hable MCP.

## Cómo funciona por dentro

### Spring AI arma el servidor

La dependencia `spring-ai-starter-mcp-server-webmvc` trae una autoconfiguración. Al arrancar, Spring busca en los beans los métodos con `@McpTool` y los registra como herramientas. En `application.properties` se dice cómo:

```properties
spring.ai.mcp.server.name=pedidos-automaticos
spring.ai.mcp.server.protocol=STATELESS
spring.ai.mcp.server.instructions=Herramientas para los pedidos de una pastelería. ...
```

`STATELESS` significa que cada `POST /mcp` se atiende solo, sin una sesión guardada en memoria. Render duerme la API cuando nadie la usa y la reinicia; una sesión en memoria se perdería en cada reinicio.

### Una herramienta

```java
@McpTool(
        name = "list_orders",
        description = "Lista los pedidos con entrega entre dos fechas...",
        annotations = @McpTool.McpAnnotations(title = "Pedidos por fecha", readOnlyHint = true, destructiveHint = false))
public List<OrderSummary> listOrders(
        @McpToolParam(description = "Primer día, como AAAA-MM-DD.") String from,
        @McpToolParam(description = "Último día...", required = false) String to) {
```

- `name` y `description` son lo que lee el modelo para decidir cuándo usarla. La descripción es una instrucción: si es vaga, el modelo la usa mal.
- `@McpToolParam` describe cada parámetro. Spring AI arma con ellos el esquema JSON que regresa `tools/list`. `required = false` lo deja fuera de la lista de obligatorios.
- `readOnlyHint` le dice al cliente si la herramienta cambia algo. Claude puede pedirle permiso a la persona antes de usar una que escribe, como `create_order`.
- Lo que regresa el método, Spring AI lo convierte a JSON y lo manda como texto.

Para los parámetros que son listas de objetos, como los pasteles de `create_order`, Spring AI lee los records y sus anotaciones `@JsonPropertyDescription`:

```java
public record CakeInput(
        @JsonPropertyDescription("Para cuántas personas es el pastel.") int people,
        @JsonPropertyDescription("Forma: \"round\" (redondo) o \"sheet\"...") String shape,
        @JsonPropertyDescription("Los pisos, de abajo hacia arriba...") List<TierInput> tiers) {
}
```

### Las herramientas llaman a los servicios

`BakeryTools` no tiene reglas de negocio. Convierte los parámetros, llama a `OrderService`, `RequestService`, `PriceListService` o `ShopService`, y convierte la respuesta. Es lo mismo que hace un controlador REST.

Gracias a eso, `create_order` valida igual que `POST /api/orders`. Como aquí no hay `@Valid` de un controlador, las reglas de Bean Validation se revisan a mano:

```java
validator.validate(request).stream()
        .min(Comparator.comparing(violation -> violation.getPropertyPath().toString()))
        .ifPresent(violation -> {
            throw new InvalidRequestException(violation.getMessage());
        });
```

`Validator` es un bean que Spring Boot ya trae con el starter de validación; se inyecta por constructor como cualquier otro.

Si una herramienta lanza una excepción, Spring AI regresa un resultado con `isError: true` y el mensaje. El modelo lo lee y puede corregirse solo: si la fecha ya pasó, le pregunta al admin la fecha correcta y vuelve a llamar.

### Lo que regresan las herramientas

La app recibe `OrderResponse`, con los pagos en una lista y la fecha en UTC, y hace sus cuentas. Un modelo de lenguaje es malo sumando y convirtiendo zonas horarias. Por eso `Summaries` le da todo hecho:

```json
{
  "customer": "Lucía Prueba",
  "delivery": "martes 15 de diciembre 2026, 16:30",
  "products": ["12 cupcakes, Chocolate sin relleno"],
  "total": 360, "paid": 100, "remaining": 260,
  "status": "pendiente"
}
```

La zona horaria viene de la pastelería (`ShopService.timeZone()`). Con ella, "el sábado a las 4" que dice el admin se vuelve una hora exacta en `create_order`:

```java
date(deliveryDate, "deliveryDate").atTime(time(deliveryTime)).atZone(zone).toInstant()
```

## La llave de conexión

### Por qué no el JWT

El JWT de la app vence a los 30 días. El admin tendría que pegar uno nuevo en Claude cada mes, y no habría forma de cortarle el acceso al asistente sin cerrar su sesión en la app. Una llave aparte dura hasta que ella la borra, y se borra sin tocar nada más.

### Cómo se crea

```java
byte[] bytes = new byte[32];
random.nextBytes(bytes);  // SecureRandom: números al azar seguros para criptografía
String key = "pa_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
```

El prefijo `pa_` sirve para reconocerla si alguien la pega donde no debe, y el filtro rechaza en seguida lo que no empieza así.

La API guarda el SHA-256 de la llave, no la llave. La respuesta de `POST /api/connection-key` es la única vez que viaja completa; después `GET` solo regresa los primeros 10 caracteres para reconocerla.

### SHA-256 y no BCrypt

Los códigos de entrada se guardan con BCrypt. BCrypt es lento a propósito y le pone sal a cada hash: si alguien roba la base, probar el millón de códigos de 6 dígitos le cuesta mucho.

La llave no se puede adivinar: 32 bytes al azar son 2^256 posibilidades. Lo lento no protege nada más. Y un hash sin sal siempre da lo mismo para la misma llave, así que se puede buscar con un índice:

```java
keys.findByKeyHash(hash(key))  // WHERE key_hash = ?, con índice único
```

Con BCrypt habría que leer todas las llaves de la base y compararlas una por una en cada petición.

### Una segunda cadena de Spring Security

`SecurityConfig` ahora tiene dos `SecurityFilterChain`:

```java
@Bean
@Order(1)
SecurityFilterChain mcpFilterChain(HttpSecurity http, ...) {
    http
            .securityMatcher("/mcp", "/mcp/**")
            .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
            .addFilterBefore(new ConnectionKeyFilter(keys), AnonymousAuthenticationFilter.class)
            ...
}
```

Spring Security prueba las cadenas en orden. `@Order(1)` pone la de MCP primero, y `securityMatcher` hace que solo atienda `/mcp`. Todo lo demás pasa a la cadena general, la del JWT, que no tiene `securityMatcher` y atiende cualquier ruta.

`ConnectionKeyFilter` lee el header, busca la llave y, si existe, deja una `ConnectionKeyAuthentication` en el `SecurityContext`. Si falta o no sirve, no hace nada, y la regla `authenticated()` responde 401 con el mismo `ProblemAuthenticationEntryPoint` de siempre.

El filtro se crea con `new` dentro de la configuración y no es `@Component` a propósito. Spring Boot registra cualquier bean que sea un `Filter` para todas las rutas de la app, y este solo debe correr en `/mcp`.

### Los servicios no se enteran

`JwtCurrentUserProvider` aprendió un caso más:

```java
if (authentication instanceof ConnectionKeyAuthentication key) {
    return Optional.of(key.getPrincipal());
}
```

Los servicios siguen preguntando `currentUser.get().shopId()` y no saben si la petición llegó de la app o de Claude. Por eso las herramientas no reciben un id de pastelería: no hay forma de que el modelo pida los datos de otra.

Esto funciona porque Spring AI, con un servidor WebMVC, corre la herramienta en el mismo hilo que atiende la petición, y el `SecurityContext` vive en ese hilo. La prueba de integración lo comprueba de punta a punta.

## Cómo se prueba

`McpServerIntegrationTest` levanta la API en un puerto de verdad (`webEnvironment = RANDOM_PORT`) y se conecta con el cliente del SDK oficial de MCP para Java, el mismo protocolo que usa Claude:

```java
var transport = HttpClientStreamableHttpTransport.builder("http://localhost:" + port)
        .endpoint("/mcp")
        .requestBuilder(HttpRequest.newBuilder().header("Authorization", "Bearer " + key))
        .build();
McpSyncClient client = McpClient.sync(transport).build();
client.initialize();
client.callTool(new McpSchema.CallToolRequest("list_orders", Map.of("from", "2026-12-15")));
```

Revisa que sin llave, con una llave inventada o con el JWT de la app la respuesta sea 401; que haya seis herramientas y solo una escriba; que cada llave vea solo su pastelería; que una llave reemplazada o borrada deje de servir; y que un error regrese su mensaje.

## Conceptos de Java y Spring que aparecieron

- **Varias `SecurityFilterChain` con `@Order` y `securityMatcher`**: una cadena por cada forma de entrar.
- **`OncePerRequestFilter`**: la clase base de Spring para un filtro que corre una vez por petición.
- **`AbstractAuthenticationToken`**: la base para tu propio tipo de `Authentication`, con su principal y sus autoridades.
- **`SecureRandom`, `MessageDigest` y `HexFormat`**: bytes al azar seguros, un hash SHA-256 y su texto en hexadecimal, todo de la biblioteca estándar de Java.
- **`@OneToOne` y `JOIN FETCH`**: la llave apunta a una persona, y la consulta trae a la persona y su pastelería en un solo viaje a la base.
- **`Validator`** de Bean Validation usado a mano, fuera de un controlador.
- **`@JsonPropertyDescription`**: una anotación de Jackson que Spring AI lee para describir los campos del esquema JSON.
- **`@SpringBootTest(webEnvironment = RANDOM_PORT)` y `@LocalServerPort`**: la API escucha en un puerto libre de verdad, para que un cliente HTTP real se conecte.
