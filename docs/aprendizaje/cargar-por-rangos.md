# Cargar por rangos y buscar en el servidor

Esta guía explica cómo la app deja de suponer que todos los pedidos están en memoria. Los archivos:

- Backend, en `backend/src/main/java/com/pedidosautomaticos/api/`: `controller/OrderController.java` (la ruta `/search`), `service/OrderService.java` (`searchByCustomer`) y `repository/OrderRepository.java` (la consulta).
- Frontend, en `frontend/src/`: `services/ordersService.ts`, `store/OrdersProvider.tsx`, `utils/ranges.ts`, `screens/CalendarScreen.tsx`, `screens/SearchScreen.tsx` y `MissingOrder` en `components/states.tsx`.

## Qué problema resuelve

Al abrir, la app pide los pedidos de 90 días atrás a un año adelante. Con eso funcionan Hoy, los atrasados y lo que falta por cobrar. Pero tres pantallas usaban esa lista como si fuera todo:

1. En el Calendario, junio aparecía vacío aunque hubo pedidos.
2. Buscar no encontraba a una clienta que pidió hace un año.
3. El link a un pedido viejo decía "No encontramos este pedido".

La base ya tenía todo: un índice por `(shop_id, delivery_at)`, la ruta `GET /api/orders?from=&to=` y `GET /api/orders/{id}`. Faltaba que la interfaz los pidiera.

## El endpoint de búsqueda

La búsqueda ya existía para la herramienta `search_orders` del MCP. Solo faltaba una ruta REST:

```java
@GetMapping("/search")
public List<OrderResponse> search(@RequestParam String q) {
    return orders.searchByCustomer(q, SEARCH_LIMIT);
}
```

`@RequestParam String q` lee `?q=` de la URL. Si falta, Spring lanza `MissingServletRequestParameterException` y `GlobalExceptionHandler` la convierte en un 400 con mensaje en español.

Hay otra ruta, `@GetMapping("/{id}")`, y "search" también podría ser un id. No hay choque porque Spring ordena las rutas de la más específica a la más general: una ruta sin variables gana sobre una con `{id}`. Además el id es un `UUID`, y "search" no se podría convertir.

La validación (al menos dos letras) vive en `OrderService` y no en el controlador, porque el MCP llama al servicio directo. Si estuviera en el controlador, la IA podría buscar con una sola letra.

## Buscar sin acentos en JPQL

La consulta compara con `LIKE`:

```sql
CAST(FUNCTION('translate', LOWER(o.customer.name), 'áéíóúüñàèìòù', 'aeiouunaeiou') AS String)
    LIKE CONCAT('%', :text, '%')
```

Por partes:

- `LOWER` pasa el nombre a minúsculas.
- `translate` es una función de PostgreSQL: cambia cada letra del segundo texto por la que está en la misma posición del tercero. "lucía" queda "lucia".
- JPQL no conoce `translate`. `FUNCTION('translate', ...)` le dice a Hibernate que la mande tal cual a la base.
- Hibernate no sabe qué tipo regresa una función que no conoce, y no acepta usarla con `LIKE`. El `CAST(... AS String)` se lo dice.

Del lado de Java, el texto que se busca también se limpia:

```java
String name = Normalizer.normalize(clean, Normalizer.Form.NFD)
        .replaceAll("\\p{M}", "")
        .toLowerCase(Locale.ROOT);
```

`NFD` separa "í" en dos caracteres: la "i" y el acento. `\p{M}` es la clase de expresión regular de esas marcas, y `replaceAll` las quita. Con los dos lados limpios, "LUCIA" encuentra a "Lucía".

El teléfono se compara sin espacios ni guiones: "1122 33" encuentra "55 1122 3344".

## El almacén recuerda qué rangos tiene

`OrdersProvider` guarda una lista de rangos cargados. Al abrir es uno solo, la ventana inicial. El Calendario pide el mes que se ve:

```ts
useEffect(() => {
  if (initialStatus === 'ready') ensureRange(visible)
}, [initialStatus, visible, ensureRange])
```

`ensureRange` decide si hay que pedirlo con `covers` (en `utils/ranges.ts`). La función ordena los rangos cargados y avanza mientras no haya hueco. Diciembre está dentro de la ventana inicial, así que no se pide. Junio no, así que va al servidor. Si se cargaron noviembre y diciembre por separado, un rango que cruza los dos también cuenta como cubierto.

Lo que llega se junta por id con lo que ya había:

```ts
setOrders((current) => list.reduce(upsert, current))
```

`upsert` reemplaza el pedido si ya existe y lo agrega si no. Así un pedido está una sola vez en memoria. Si se cobra desde Buscar, Hoy y el Calendario ven el cambio, porque leen la misma lista.

### Por qué un `useRef` para lo que va en camino

Si el usuario cambia de mes dos veces rápido, `ensureRange` se puede llamar dos veces antes de que React vuelva a pintar. Con `useState`, la segunda llamada leería el valor de antes y mandaría otra petición. Un `useRef` cambia en el momento:

```ts
const requested = useRef(new Set<string>())
// ...
if (requested.current.has(key) || covers(loadedRef.current, range)) return
requested.current.add(key)
```

Si la petición falla, la clave se borra del `Set` para que "Intentar de nuevo" la vuelva a mandar.

Lo que sí se ve en pantalla (los rangos cargados, los errores) va en `useState`, porque al cambiar hay que redibujar.

## El pedido que no está en memoria

`MissingOrder` se muestra cuando el detalle no encuentra el pedido. Antes solo decía que no existía. Ahora, cuando la carga inicial termina, pide el pedido al servidor con `fetchOrder(id)`:

- Mientras llega: el esqueleto de carga.
- Si llega: se agrega a la lista, el detalle lo encuentra y la pantalla cambia sola.
- Si el servidor responde 404: "No encontramos este pedido".
- Si falla la red: un botón para intentar de nuevo.

## Buscar con pausa

La pantalla Buscar espera 300 ms después de la última letra antes de preguntar:

```ts
useEffect(() => {
  if (!canSearch) return
  let cancelled = false
  const timer = setTimeout(() => {
    searchOrders(q).then(/* ... */)
  }, PAUSE_MS)
  return () => {
    cancelled = true
    clearTimeout(timer)
  }
}, [key, canSearch])
```

Cada letra vuelve a correr el efecto. La función de limpieza cancela el temporizador anterior, así que "maria" manda una petición y no cinco. La bandera `cancelled` evita otro problema: si la respuesta de "mar" llega después que la de "maria", se ignora.

La respuesta guarda solo los ids. La pantalla lee cada pedido de la lista del almacén, así que si alguien registra un pago desde el resultado, se ve el cambio sin buscar otra vez.

## Modo muestra

Sin API, los mismos servicios hacen lo mismo con `localStorage`: `getOrdersBetween` filtra por fecha y `searchOrders` busca con las mismas reglas que el backend (minúsculas, sin acentos, teléfono sin espacios, del más reciente al más viejo, hasta 50). Así la app se porta igual en los dos modos y las pruebas del frontend cubren el mismo comportamiento.

## Pruebas

- `OrderApiIntegrationTest.buscaEnTodosLosPedidosPorNombreOTelefono`: un pedido de hace dos años aparece al buscar, "LUCIA" encuentra a "Lucía", el teléfono con espacios funciona, el cliente de otra pastelería no sale y una letra sola da 400.
- `ordersService.test.ts`: la ventana inicial deja fuera un pedido de 2030, `getOrder` sí lo trae, y la búsqueda sin acentos y por teléfono regresa los pedidos en orden.
- `ranges.test.ts`: `covers` con rangos dentro, fuera, pegados, encimados y con hueco.

## Conceptos que aparecieron

- Rutas fijas contra rutas con variable en Spring MVC: la más específica gana.
- `FUNCTION(...)` en JPQL para llamar funciones propias de la base, y `CAST` para decirle a Hibernate el tipo.
- `java.text.Normalizer` y la forma NFD para quitar acentos.
- `useRef` contra `useState`: el ref cambia en el momento y no redibuja; el estado redibuja y se lee en el siguiente render.
- Debounce con `setTimeout` y la limpieza de `useEffect`.
- Un solo almacén normalizado por id, en lugar de una copia de los datos por pantalla.
