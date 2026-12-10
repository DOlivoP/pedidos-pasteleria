# El link para clientes: endpoints públicos, JSONB y límite de peticiones

Esta guía explica cómo un cliente sin cuenta manda una solicitud a la pastelería, cómo la pastelería la acepta y cómo se protege la API de quien quiera llenarla de basura. Los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`, sobre todo en `service/RequestService.java`, `service/PriceListService.java`, `service/QuoteCalculator.java` y `security/RateLimiter.java`. La migración es `V4__create_price_lists_and_requests.sql`.

## Qué problema resuelve

Hasta la Fase 10, todo lo de la API pedía sesión. El link para clientes es lo contrario: lo abre cualquier persona con el link, sin cuenta. Eso trae tres preguntas:

- ¿Cómo sabe la API de qué pastelería es la solicitud, si no hay token? Por el `slug` en la ruta: `/api/public/shops/dona-lupe`.
- ¿Cómo se calcula el precio, si el cliente puede mandar el número que quiera? La API lo calcula con la lista de precios guardada.
- ¿Qué impide que alguien mande diez mil solicitudes? Un límite por hora, por IP y por teléfono.

## El recorrido completo

1. El cliente abre `#/p/dona-lupe`. La app pide `GET /api/public/shops/dona-lupe` y recibe el nombre de la pastelería y su lista de precios.
2. Llena el formulario. El precio aproximado lo calcula la app con `quote.ts` mientras escribe, para que lo vea al momento.
3. Manda el formulario: `POST /api/public/shops/dona-lupe/requests`. La API revisa el límite, valida los datos, vuelve a calcular el precio con `QuoteCalculator` y guarda la solicitud con estado `NEW`.
4. En la pastelería, Luis abre Solicitudes: `GET /api/requests`, con su token.
5. Si la acepta, la app abre el formulario de pedido con los datos de la solicitud. Al guardar, manda `POST /api/orders` con `requestId`. La API crea el pedido y marca la solicitud como `ACCEPTED` en la misma transacción.
6. Si la rechaza: `POST /api/requests/{id}/reject`.

## Rutas públicas en Spring Security

`SecurityConfig` tiene una lista `PUBLIC_PATHS` con las rutas que no piden token. Se agregó una línea:

```java
"/api/public/**",
```

`**` quiere decir "cualquier cosa debajo de esta ruta". Todo lo demás sigue pidiendo token.

Hay un detalle en el frontend. Si alguien del equipo abre el link de su propia pastelería con una sesión vencida, la app mandaría el token viejo. Spring Security revisa cualquier token que llegue, aunque la ruta sea pública, y respondería 401. Por eso `apiRequest` tiene la opción `{ auth: false }`, y los dos endpoints públicos nunca mandan el token.

## La lista de precios

### Dos tablas

`price_lists` tiene una fila por pastelería, con los precios fijos: por persona en pastel redondo y de plancha, por piso extra, por cupcake, por pastel individual, los tres niveles de decoración y el envío. Su llave primaria es `shop_id`, porque cada pastelería tiene una sola lista.

`price_options` tiene los sabores, rellenos y extras. Cada fila dice de qué tipo es (`FLAVOR`, `FILLING` o `EXTRA`), su nombre, su precio y su posición en la lista.

### `@ElementCollection` y `@Embeddable`

Un sabor no tiene vida propia: no se busca por id ni existe sin su lista. En JPA eso se mapea como una colección de valores:

```java
@ElementCollection
@CollectionTable(name = "price_options", joinColumns = @JoinColumn(name = "shop_id"))
@OrderColumn(name = "position")
private List<PriceOption> options;
```

- `@ElementCollection` dice que es una lista de valores, no de entidades.
- `@CollectionTable` dice en qué tabla viven y con qué columna se unen a la lista.
- `@OrderColumn` guarda la posición de cada uno, para que regresen en el mismo orden.

`PriceOption` es un `record` marcado con `@Embeddable`: un objeto sin id que se guarda dentro de otra cosa. Un record sirve porque sus datos no cambian; para editar la lista, `PriceList.replace(...)` pone una lista nueva.

### `DEFERRABLE`: la restricción que espera al commit

La tabla tiene una restricción para que no haya dos sabores con el mismo nombre en la misma pastelería. Normalmente PostgreSQL la revisa después de cada `UPDATE`.

El problema aparece al intercambiar dos sabores de lugar. La posición 0 era "Vainilla" y la 1 era "Chocolate". Hibernate actualiza fila por fila:

```
UPDATE price_options SET name = 'Chocolate' WHERE position = 0   -- ahora hay dos "Chocolate"
UPDATE price_options SET name = 'Vainilla'  WHERE position = 1
```

Después del primer `UPDATE` hay dos "Chocolate", y PostgreSQL rechaza el cambio aunque al final todo quede bien. Con `DEFERRABLE INITIALLY DEFERRED`, PostgreSQL espera al commit para revisar la restricción. La prueba `dejaIntercambiarDosSaboresDeLugar` hace este intercambio; al quitar `DEFERRABLE` de la migración, falla con "duplicate key".

### Las mismas reglas en los dos lados

`PriceListService.update` limpia la lista (quita espacios de los nombres y renglones vacíos) y la valida con los mismos mensajes que `pricesService.ts`: precios en pesos enteros, nada negativo, nombres sin repetir. El frontend valida para avisar sin esperar al servidor. La API valida porque es la única que no se puede saltar: cualquiera puede mandar una petición con curl.

## Las solicitudes y JSONB

### Qué es JSONB

PostgreSQL tiene dos tipos para guardar JSON: `json` guarda el texto tal cual, y `jsonb` lo guarda ya interpretado, en un formato binario. Con `jsonb` la base revisa que sea JSON válido y se puede consultar por dentro:

```sql
SELECT content->>'decoration' FROM order_requests;
```

### Qué va en columnas y qué va en JSONB

`order_requests` tiene columnas normales para lo que se filtra u ordena: la pastelería, el estado, el nombre y teléfono del cliente, la fecha de entrega, el precio estimado y cuándo llegó. Lo demás (productos, decoración, extras, diseño, forma de entrega) va en `content`.

La razón: una solicitud nunca se edita. Se lee entera y, al aceptarla, sus datos se copian a un pedido, que sí tiene tablas normales. Hacer tablas de productos y pisos solo para solicitudes duplicaría todo el mapeo de pedidos.

### Cómo se mapea

Hibernate puede mapear JSONB a objetos, pero depende de una librería de JSON configurada dentro de Hibernate. Aquí se eligió algo más simple: en la entidad, `content` es un `String`:

```java
@Column(nullable = false, columnDefinition = "jsonb")
@ColumnTransformer(write = "?::jsonb")
private String content;
```

`@ColumnTransformer(write = "?::jsonb")` cambia el SQL que genera Hibernate: en lugar de guardar `?`, guarda `?::jsonb`, que convierte el texto a JSONB. Sin eso, PostgreSQL rechaza el `INSERT` porque recibe texto en una columna `jsonb`.

`RequestMapper` convierte entre ese `String` y el record `RequestContent` con Jackson (`JsonMapper`), el mismo que Spring usa para leer y escribir los cuerpos de las peticiones. Así los productos se guardan con la misma forma que usa la app.

Para revisar que se guardó como objeto y no como un texto entre comillas:

```sql
SELECT jsonb_typeof(content) FROM order_requests;   -- debe decir "object"
```

## El precio lo calcula el servidor

El formulario es público. Cualquiera puede abrir las herramientas del navegador y mandar `"estimatedPrice": 1`. Por eso `PublicRequestInput` ni siquiera tiene ese campo: Jackson lo ignora, y `RequestService.submit` calcula el precio con `QuoteCalculator` y la lista guardada.

`QuoteCalculator` es la misma regla que `quote.ts`, escrita en Java con `BigDecimal`. Es una clase con un método `static` y sin dependencias, así que sus pruebas no necesitan Spring ni base: le pasas productos y una lista de precios, y revisas el total.

## Aceptar en una sola transacción

En el modo muestra, aceptar eran dos pasos en el navegador: crear el pedido y luego marcar la solicitud. Si la app se cerraba entre los dos, quedaba un pedido con su solicitud todavía "nueva", y alguien podía aceptarla otra vez.

Con la API, `OrderService.create` hace los dos pasos dentro de un método `@Transactional`:

```java
OrderRequest fromRequest = request.requestId() == null
        ? null
        : requests.loadForReview(request.requestId(), me.shopId());   // 404 o 409 si no se puede
// ... arma el pedido ...
if (fromRequest != null) {
    fromRequest.accept(orders.save(order), author, Instant.now());
}
return saveAndMap(order);   // saveAndFlush: escribe todo
```

Si algo falla en cualquier punto, Spring deshace la transacción y no se guarda ni el pedido ni el cambio de la solicitud.

`loadForReview` revisa que la solicitud sea de la pastelería del token y que siga `NEW`. Si ya se revisó, responde 409 antes de crear nada.

### Dos personas al mismo tiempo: `@Version`

`loadForReview` no basta si Ana y Luis aceptan la misma solicitud en el mismo segundo: los dos la leen como `NEW`. Para eso `OrderRequest` tiene `@Version`, igual que los pedidos desde la Fase 9. Hibernate guarda así:

```sql
UPDATE order_requests SET status = 'ACCEPTED', version = 1 WHERE id = ? AND version = 0
```

El segundo en llegar no encuentra `version = 0`, el `UPDATE` cambia cero filas y Hibernate lanza `ObjectOptimisticLockingFailureException`. Toda su transacción se deshace, incluido su pedido. `GlobalExceptionHandler` revisa qué entidad chocó (`getPersistentClassName()`) y responde 409 con "Esta solicitud ya se revisó.".

## El límite de peticiones

### La cubeta de fichas

Bucket4j usa un algoritmo llamado *token bucket*. Imagina una cubeta con 5 fichas. Cada solicitud gasta una. Si la cubeta está vacía, la API responde 429. Las fichas vuelven poco a poco: con 5 por hora, una cada 12 minutos (`refillGreedy`). Así, quien se pasó no espera una hora entera, solo a que vuelva una ficha.

```java
Bandwidth bandwidth = Bandwidth.builder()
        .capacity(perHour)
        .refillGreedy(perHour, Duration.ofHours(1))
        .build();
```

### Una cubeta por llave, en Caffeine

`RateLimiter` guarda una cubeta por cada llave, como `solicitudes-ip:10.0.0.1` o `solicitudes-telefono:5512345678`. Las cubetas viven en un caché de Caffeine:

```java
Caffeine.newBuilder()
        .expireAfterAccess(Duration.ofHours(2))
        .maximumSize(100_000)
        .build();
```

- `expireAfterAccess`: una cubeta que nadie usa en dos horas se borra. Para entonces ya estaría llena otra vez, así que borrarla no cambia nada.
- `maximumSize`: si alguien manda peticiones desde un millón de IP distintas, el caché no crece sin fin y se come la memoria.

### Dónde se revisa

En `RequestService.submit`, el límite por IP va antes de tocar la base: si alguien está inundando el formulario, sus peticiones se cortan sin costo. El límite por teléfono va después de validar el teléfono, porque necesita los dígitos limpios.

En `AuthController`, crear cuenta y pedir código comparten un límite por IP, porque los dos mandan un código.

### Configurable con properties

Los números viven en `application.properties`:

```properties
pedidos.rate-limit.requests-per-ip=5
pedidos.rate-limit.requests-per-phone=3
pedidos.rate-limit.codes-per-ip=10
```

`RateLimitProperties` es un record con `@ConfigurationProperties("pedidos.rate-limit")`, como `AuthProperties` en la Fase 10. Spring convierte `requests-per-ip` en `requestsPerIp` solo.

Las pruebas mandan muchas peticiones desde la misma IP (en MockMvc siempre es `127.0.0.1`). Por eso la configuración de pruebas sube los límites a 10 000. `RateLimitIntegrationTest` los baja a 2 con `@SpringBootTest(properties = "pedidos.rate-limit.requests-per-ip=2")`. Como esa propiedad es distinta, Spring arma un contexto aparte para esa clase, con su propio `RateLimiter` y sin contadores de otras pruebas.

### Por qué en memoria

La decisión 17 tiene la justificación completa. En resumen: un atacante no puede reiniciar la API; con varias copias el límite se multiplica pero sigue frenando una inundación; y guardar contadores en la base agrega una escritura por petición justo cuando hay más carga. Cuando el código se mande por SMS y cada uno cueste dinero, conviene cambiar a contadores en PostgreSQL o Redis. Bucket4j tiene módulos para los dos.

### La IP detrás de un proxy

`HttpServletRequest.getRemoteAddr()` regresa la IP que abrió la conexión. En un hosting, esa conexión la abre el proxy, y todos los clientes parecerían la misma IP. Al publicar la API hay que configurar `server.forward-headers-strategy` para que Spring lea la IP real del header `X-Forwarded-For`, y solo cuando ese header viene del proxy.

## La zona horaria de "mañana"

La entrega debe ser a partir de mañana. Pero "mañana" depende de dónde estés: a las 11 p. m. en la Ciudad de México ya es mañana en UTC. La regla se cuenta en la zona horaria de la pastelería, que vive en `shops.time_zone`:

```java
ZoneId zone = shop.getTimeZone();
Instant tomorrow = LocalDate.now(clock.withZone(zone))
        .plusDays(1)
        .atStartOfDay(zone)
        .toInstant();
```

`LocalDate.now(...)` es la fecha de hoy en esa zona. `plusDays(1).atStartOfDay(zone)` es la medianoche de mañana ahí. `toInstant()` lo convierte a un instante exacto para compararlo con la fecha de entrega. `Clock` es un bean desde la Fase 10, así que una prueba puede fijar la hora.

## Pruebas

- `QuoteCalculatorTest` (7): el cálculo del precio, sin Spring.
- `RateLimiterTest` (2): la cubeta se vacía y pide esperar 20 minutos; cada llave tiene su propia cubeta.
- `RequestApiIntegrationTest` (9), contra PostgreSQL en Docker:
  - el cliente ve la pastelería sin sesión, y un slug que no existe da 404;
  - el servidor ignora el precio que manda el cliente;
  - otra pastelería no ve ni puede rechazar la solicitud;
  - la lista guardada cambia el precio estimado;
  - intercambiar dos sabores funciona gracias a `DEFERRABLE`;
  - precios con centavos y nombres repetidos se rechazan;
  - aceptar crea un solo pedido, y aceptar otra vez da 409;
  - una solicitud rechazada ya no se convierte en pedido.
- `RateLimitIntegrationTest` (1): la tercera solicitud desde la misma IP da 429, y otra IP todavía puede mandar.

## Del lado del frontend

- `requestsService` y `pricesService` llaman a la API cuando `VITE_API_URL` está configurada, igual que `ordersService` en la Fase 9.
- `shopService.getMyShop()` pide `GET /api/shop`, y Ajustes arma el link con el slug real.
- `ordersService.createOrder` con API manda `requestId` y deja que el servidor haga lo demás.
- Con la API, el formulario público no pide foto: las fotos llegan en la Fase 12.

## Conceptos de Java y Spring que aparecieron

- **`@ElementCollection`, `@CollectionTable`, `@OrderColumn`:** una lista de valores sin id propio, en otra tabla y con orden.
- **`@Embeddable`:** un objeto que se guarda dentro de otro, sin tabla ni id propios. Funciona con records.
- **`@ColumnTransformer`:** cambia el SQL que genera Hibernate para una columna.
- **`DEFERRABLE INITIALLY DEFERRED`:** una restricción de PostgreSQL que se revisa al hacer commit.
- **JSONB:** JSON guardado en formato binario, validado y consultable.
- **`JsonMapper` (Jackson):** convierte objetos de Java a JSON y de regreso. En Spring Boot 4 vive en `tools.jackson`.
- **Token bucket (Bucket4j):** un límite que permite ráfagas pequeñas y recupera fichas con el tiempo.
- **Caffeine:** un caché en memoria con tiempo de vida y tamaño máximo.
- **`@SpringBootTest(properties = ...)`:** cambia propiedades solo para una clase de prueba, con su propio contexto.
- **`ZoneId`, `LocalDate`, `Instant`:** fechas con y sin zona horaria, y cómo pasar de una a otra.
- **`HttpServletRequest`:** la petición tal como llegó; Spring la inyecta si la pides como parámetro del controlador.
