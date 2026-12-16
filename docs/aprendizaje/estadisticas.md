# Estadísticas: consultas con GROUP BY, proyecciones y zonas horarias

Esta guía explica cómo el servidor calcula la pestaña Resumen. Los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`:

- `repository/StatsRepository.java`: las consultas.
- `repository/stats/`: los records que regresan.
- `service/StatsPeriod.java`: los periodos.
- `service/StatsService.java`: junta todo.
- `controller/StatsController.java` y `mcp/BakeryTools.java`: los dos que lo usan.

## Qué problema resuelve

La dueña quiere saber cuánto vendió esta semana, cuánto dinero entró, qué se vende más, por dónde llegan los pedidos, quién compra y cómo le fue a cada persona del equipo. También quiere preguntárselo a Claude por el MCP.

Hay dos formas de equivocarse. Una es hacer las cuentas en dos lugares (la pantalla y la IA) y que no coincidan. La otra es pedirle a un modelo de lenguaje que sume una lista de 80 pedidos: los modelos se equivocan sumando listas largas. Por eso hay un solo `StatsService`, y la herramienta `sales_summary` le entrega a la IA los números ya calculados.

## Hacer las cuentas en la base

La forma directa sería traer los pedidos y sumarlos en Java:

```java
List<Order> week = orders.findDeliveriesBetween(shopId, from, to);
BigDecimal total = week.stream()
        .filter(o -> o.getStatus() != OrderStatus.CANCELLED)
        .map(Order::getTotalPrice)
        .reduce(BigDecimal.ZERO, BigDecimal::add);
```

Funciona, pero para un año trae miles de pedidos con sus renglones y pagos, y Hibernate arma un objeto por cada fila, solo para regresar un número. PostgreSQL sabe sumar:

```sql
SELECT COUNT(*), SUM(total_price)
FROM orders
WHERE shop_id = ? AND delivery_at >= ? AND delivery_at < ? AND status <> 'CANCELLED';
```

Regresa una sola fila. En `StatsRepository` esa consulta está escrita en JPQL:

```java
@Query("""
        SELECT new com.pedidosautomaticos.api.repository.stats.Totals(COUNT(o), SUM(o.totalPrice))
        FROM Order o
        WHERE o.shop.id = :shopId
          AND o.deliveryAt >= :from AND o.deliveryAt < :to
          AND o.status <> com.pedidosautomaticos.api.model.OrderStatus.CANCELLED
        """)
Totals sales(@Param("shopId") UUID shopId, @Param("from") Instant from, @Param("to") Instant to);
```

Tres cosas nuevas:

- JPQL habla de clases, no de tablas. `Order o` es la entidad, `o.totalPrice` su campo y `o.shop.id` sigue la relación. Hibernate lo traduce al SQL de arriba.
- El enum se escribe con su nombre completo. `com.pedidosautomaticos.api.model.OrderStatus.CANCELLED` es una constante de Java dentro de la consulta. Hibernate la cambia por `'CANCELLED'`, el texto que guarda la columna.
- `SELECT new ...Totals(...)` es una proyección. En lugar de regresar entidades, Hibernate llama al constructor del record con los valores de cada fila. El nombre del record va completo, con su paquete, porque JPQL no conoce los `import` de Java.

## GROUP BY: una fila por grupo

Para "qué se vende más" no basta un total: hace falta uno por producto.

```java
SELECT new ...ProductSales(l.productName, SUM(l.quantity), SUM(l.unitPrice * l.quantity))
FROM Order o JOIN o.lines l
WHERE ...
GROUP BY l.productName
ORDER BY SUM(l.quantity) DESC, l.productName
```

- `JOIN o.lines l` recorre los renglones de cada pedido. En SQL es un `JOIN order_lines ON order_lines.order_id = orders.id`.
- `GROUP BY l.productName` junta los renglones con el mismo nombre en una fila, y `SUM` suma dentro de cada grupo.
- Todo lo que sale en el `SELECT` tiene que estar en el `GROUP BY` o dentro de una función como `SUM` o `COUNT`. Si pidieras `l.unitPrice` suelto, PostgreSQL no sabría de cuál renglón del grupo tomarlo y daría error.
- El segundo criterio de `ORDER BY` (`l.productName`) desempata. Sin él, dos productos con las mismas piezas podrían salir en distinto orden cada vez, y una prueba fallaría a veces.

El parámetro `Limit limit` le dice a Spring Data cuántas filas traer (`Limit.of(5)`). Se traduce a un `LIMIT 5` en SQL.

El equipo usa dos `JOIN` seguidos: `FROM Order o JOIN o.payments p JOIN p.receivedBy u` llega del pedido a sus pagos y de cada pago a la persona que lo recibió.

## El NULL de SUM

Si no hay pedidos en la semana, `COUNT` regresa 0 pero `SUM` regresa `NULL`, no 0. Ese `NULL` llegaría a Java como `null`, y el primer `.add()` lanzaría `NullPointerException`. El record lo resuelve en su constructor compacto:

```java
public record Totals(Long count, BigDecimal amount) {
    public Totals {
        count = count == null ? 0 : count;
        amount = amount == null ? BigDecimal.ZERO : amount;
    }
}
```

Un constructor compacto es el de un record sin la lista de parámetros. Corre antes de guardar los campos y puede cambiar los valores. Los componentes son `Long` y no `long` porque Hibernate busca un constructor que acepte lo que regresa `COUNT` (un `Long`) y lo que puede regresar `SUM` (también `null`).

## Repository en lugar de JpaRepository

```java
public interface StatsRepository extends Repository<Order, UUID> {
```

`JpaRepository` trae `save`, `delete`, `findAll` y más. `Repository` está vacío: solo marca la interfaz para que Spring Data la implemente. Aquí solo se lee, así que no tiene sentido ofrecer `save`.

## Los periodos y la zona horaria

La base guarda instantes en UTC: `2026-12-21T05:30:00Z`. Pero "la semana del 14 al 20" es de la pastelería, en Ciudad de México, que está seis horas atrás. `StatsPeriod` trabaja en dos pasos:

1. Arma el periodo en días de calendario, con `LocalDate`, que no tiene hora ni zona:

   ```java
   case WEEK -> date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
   ```

   `previousOrSame(MONDAY)` regresa el mismo día si ya es lunes, o el lunes anterior.

2. Lo vuelve instantes con la zona, solo al final:

   ```java
   first.atStartOfDay(zone).toInstant()   // lunes 14, 00:00 en México → 2026-12-14T06:00:00Z
   ```

El periodo va de `first` (incluido) a `end` (sin incluir). Con el final abierto, el domingo a las 23:59:59.999 entra y el lunes a las 00:00 ya no, sin tener que escribir "23:59:59" en ningún lado. Por eso todas las consultas usan `>= :from AND < :to`.

El periodo anterior se pide con `before(range)`: el periodo que contiene al día antes de `first`. Para un mes eso da el mes anterior completo, sin importar si tiene 28 o 31 días.

## El porcentaje con BigDecimal

```java
now.subtract(before).multiply(HUNDRED).divide(before, 0, RoundingMode.HALF_UP).intValueExact();
```

`BigDecimal.divide` sin escala lanza una excepción si el resultado no tiene fin (680 entre 300 es 2.2666...). Con `divide(before, 0, HALF_UP)` se pide el resultado sin decimales y redondeado como en la escuela: 226.67 queda en 227. Si `before` es cero no hay división posible, y el método regresa `null`: un "+∞ %" no le dice nada a la dueña.

## @PreAuthorize en el servicio

En los demás endpoints de solo dueña, `@PreAuthorize(Roles.OWNER_ONLY)` está en el controlador. Aquí está en `StatsService.summary`, porque hay dos caminos para llegar:

```
GET /api/stats  → StatsController → StatsService.summary
MCP sales_summary → BakeryTools     → StatsService.summary
```

`@PreAuthorize` funciona en cualquier bean de Spring, no solo en controladores. Spring envuelve el bean en un proxy, y el proxy revisa la regla antes de llamar al método real. Con la regla en el servicio, ninguno de los dos caminos se la puede saltar. La llave del MCP lleva el rol de su dueña, leído de la base en cada petición: si la dueña pasa a equipo, su llave deja de ver el Resumen.

## Las pruebas

- `StatsPeriodTest`: los periodos y el porcentaje. Son cuentas de Java puras y no necesitan Spring.
- `StatsApiIntegrationTest`: la API completa contra PostgreSQL con Testcontainers. Cada pedido del `setUp` prueba una regla: un pedido cancelado, uno del domingo a las 23:30 (que en UTC ya es lunes), uno del lunes a la 1 de la mañana, un pago de la semana anterior y una pastelería ajena.
- `McpServerIntegrationTest`: `sales_summary` regresa lo mismo que `/api/stats`, y una dueña que pasa a equipo ya no lo ve.

## Conceptos de Java y Spring que aparecieron

- Agregaciones en JPQL: `COUNT`, `SUM`, `GROUP BY`, `ORDER BY` con una función.
- Proyecciones con `SELECT new`: un record en lugar de entidades.
- `Repository` frente a `JpaRepository`, y `Limit` de Spring Data.
- Constructor compacto de un record para limpiar los valores.
- `LocalDate` frente a `Instant`, `ZoneId`, `atStartOfDay` y `TemporalAdjusters`.
- Rangos con el final abierto.
- `BigDecimal.divide` con escala y `RoundingMode`.
- `@PreAuthorize` en un servicio, con el proxy de Spring.
- Enums con `switch` de expresión (`case DAY -> ...`).
