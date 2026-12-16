# Por cobrar: una subconsulta con SUM y un solo cálculo para tres lugares

Esta guía explica cómo se calcula lo que falta por cobrar. Los archivos:

- Backend, en `backend/src/main/java/com/pedidosautomaticos/api/`: `repository/OrderRepository.java` (`findUnpaid`), `service/OrderService.java` (`findUnpaid`), `dto/order/UnpaidOrdersResponse.java`, `controller/OrderController.java` (la ruta `/unpaid`) y `mcp/BakeryTools.java` (`pending_payments`).
- Frontend, en `frontend/src/`: `services/ordersService.ts` (`getUnpaidOrders`), `store/useUnpaid.ts`, `screens/UnpaidScreen.tsx` y la tarjeta `UnpaidCard` en `screens/StatsScreen.tsx`.

## Qué problema resuelve

La dueña quiere saber cuánto dinero falta por entrar de los pedidos que ya anotó. En esta pastelería un pastel no sale sin pagarse completo, así que todo lo que falta es de pedidos pendientes: los de hoy, los que vienen y los atrasados (ya pasó su fecha y nadie los marcó como entregados).

El mismo número aparece en tres lugares: la tarjeta del Resumen, la pantalla Por cobrar y la respuesta de la IA cuando le preguntan "¿cuánto me deben?". Los tres usan `OrderService.findUnpaid`, igual que el Resumen y `sales_summary` comparten `StatsService`.

## La consulta

```java
@Query("""
        SELECT o FROM Order o
        WHERE o.shop.id = :shopId
          AND o.status = com.pedidosautomaticos.api.model.OrderStatus.PENDING
          AND o.totalPrice > (SELECT COALESCE(SUM(p.amount), 0) FROM Order paid JOIN paid.payments p WHERE paid = o)
        ORDER BY o.deliveryAt
        """)
List<Order> findUnpaid(@Param("shopId") UUID shopId);
```

La parte nueva es la subconsulta entre paréntesis. Para cada pedido `o` de la consulta de afuera, suma los pagos de ese mismo pedido. Se llama subconsulta correlacionada porque usa `o`, que viene de afuera.

`Payment` no tiene un campo que apunte a su pedido: la relación vive en `Order` (`@OneToMany` con `@JoinColumn(name = "order_id")`). Por eso la subconsulta no puede escribir `WHERE p.order = o`. En su lugar parte de otro alias del pedido, `paid`, recorre sus pagos con `JOIN paid.payments p` y se queda con el que es igual a `o`.

### Por qué `COALESCE`

Un pedido sin anticipo no tiene pagos. `SUM` sobre cero filas no da 0, da `NULL`. Y en SQL cualquier comparación con `NULL` da "desconocido", que el `WHERE` trata como falso:

```sql
600 > NULL   -- desconocido, el pedido no sale
600 > 0      -- verdadero
```

`COALESCE(x, 0)` regresa `x` si no es `NULL`, y 0 si lo es. Sin él, los pedidos sin anticipo (los que más deben) no aparecerían.

### ¿Por qué no sumar en Java?

Se podría traer cada pedido pendiente y preguntarle `order.remaining()`. Funciona, pero trae también los que ya están pagados completos, con sus renglones y pagos, solo para descartarlos. La base hace la cuenta y regresa solo los que deben.

Una vez que llegan, el total sí se suma en Java con `Order::remaining`, porque esos pedidos ya están cargados para armar la respuesta.

## El servicio y la herramienta del MCP

```java
@Transactional(readOnly = true)
public UnpaidOrdersResponse findUnpaid() {
    List<Order> unpaid = orders.findUnpaid(currentUser.get().shopId());
    BigDecimal total = unpaid.stream().map(Order::remaining).reduce(BigDecimal.ZERO, BigDecimal::add);
    return new UnpaidOrdersResponse(total, unpaid.stream().map(mapper::toResponse).toList());
}
```

`reduce(BigDecimal.ZERO, BigDecimal::add)` empieza en cero y suma uno por uno. Si la lista está vacía, regresa el cero inicial. Es dinero, así que se usa `BigDecimal` y no `double`.

`pending_payments` antes armaba su propia lista: pedía de hoy a 14 días y filtraba en Java. Dejaba fuera los atrasados y contaba los entregados con saldo. Ahora solo convierte la respuesta del servicio al formato corto que lee la IA. Perdió los parámetros `from` y `to`: el total ya no depende de fechas.

## La tarjeta y la pantalla

`useUnpaid` es un hook que usan las dos. Pide la lista una vez y guarda solo los ids. Cada vez que pinta, busca cada pedido en el almacén y vuelve a filtrar:

```ts
const orders = result.ids
  .map(getOrder)
  .filter((o): o is Order => o !== undefined && o.status === 'pending' && getPaymentSummary(o).remaining > 0)
```

Si alguien registra el último pago de un pedido, el almacén cambia ese pedido, el filtro lo saca y el total baja, sin volver a llamar al servidor. Es el mismo truco que usa Buscar desde la fase 31.

`(o): o is Order` es un type guard de TypeScript: le dice al compilador que lo que pasa el filtro ya no es `undefined`.

La tarjeta va al final del Resumen, fuera de las tarjetas del periodo, y lo dice en su texto: "No cambia con el periodo". La pantalla separa los atrasados, hoy y próximos, y los atrasados van en rojo.

## Modo muestra

`getUnpaidOrders` hace la misma cuenta con los pedidos de `localStorage`: pendientes con saldo, del más próximo al más lejano. La prueba del frontend repite el caso del backend: uno que debe, uno viejo sin anticipo que sale primero, uno pagado, uno entregado y uno cancelado.

## Pruebas

- `OrderApiIntegrationTest.sumaLoQueFaltaPorCobrarDeLosPedidosPendientes`: total de $1,000 con el pedido viejo primero, sin el pagado, el entregado ni el cancelado.
- `OrderApiIntegrationTest.sinPedidosPorCobrarElTotalEsCero`: el pedido de otra pastelería no cuenta y el total es 0, no `null`.
- `McpServerIntegrationTest.sumaLoQueFaltaPorCobrar`: la herramienta sigue dando $260 con el servicio nuevo.
- `ordersService.test.ts`: el mismo caso en modo muestra.

## Conceptos que aparecieron

- Subconsulta correlacionada en JPQL, y cómo recorrer una relación `@OneToMany` que solo existe de un lado.
- `NULL` en SQL: `SUM` de nada da `NULL` y las comparaciones con `NULL` no son verdaderas. `COALESCE` lo arregla.
- `Stream.reduce` con `BigDecimal`.
- Un solo método de servicio para la API REST y el MCP.
- Type guards de TypeScript en `filter`.
