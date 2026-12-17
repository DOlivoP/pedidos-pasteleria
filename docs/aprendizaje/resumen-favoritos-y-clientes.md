# Lo favorito, las solicitudes y los clientes: JOIN a colecciones, CASE WHEN, WITH y EXISTS

Esta guía explica las tres cuentas que se agregaron al Resumen en la Fase 44. Sigue a `estadisticas.md`, que explica cómo funciona el resto del Resumen. Los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`:

- `repository/StatsRepository.java`: las consultas `optionChoices`, `requests` y `customers`.
- `repository/stats/`: `OptionChoice`, `RequestCounts` y `CustomerCounts`, lo que regresan.
- `dto/stats/`: `FavoritesDto`, `FavoriteOption`, `RequestsDto` y `CustomersDto`, lo que sale en el JSON.
- `service/StatsService.java`: los métodos `favorites`, `requests` y `customers`, que convierten lo de la base en la respuesta.

## Qué problema resuelve

La dueña quería tres respuestas más:

1. De su producto estrella, qué opción piden más en cada grupo (sabor, relleno, tamaño).
2. De las solicitudes que llegaron por el link, cuántas aceptó.
3. De los clientes que le compraron, cuántos son nuevos y cuántos regresan.

Las tres salen de datos que ya se guardaban. No hubo migración.

## 1. Lo favorito: COUNT(DISTINCT) y JOIN a un @ElementCollection

### Qué producto

Primero hay que escoger el producto. Se usa el que aparece en más pedidos, no el de más piezas: una docena de cupcakes son 12 piezas, y por piezas los cupcakes le ganarían a un pastel que se pidió en diez pedidos distintos.

```sql
SELECT new com.pedidosautomaticos.api.repository.stats.ProductSales(
    l.productName, SUM(l.quantity), SUM(l.unitPrice * l.quantity))
FROM Order o JOIN o.lines l
WHERE ...
GROUP BY l.productName
ORDER BY COUNT(DISTINCT o) DESC, SUM(l.quantity) DESC, l.productName
```

Después del `JOIN` hay una fila por renglón. Si un pedido trae dos pasteles redondos en renglones distintos (uno de chocolate y otro de vainilla), `COUNT(o)` lo contaría dos veces. `COUNT(DISTINCT o)` cuenta cada pedido una sola vez. Si dos productos empatan en pedidos, gana el de más piezas.

La consulta se llama con `Limit.of(1)`, que Spring Data traduce a `LIMIT 1` en el SQL. Regresa una lista con uno o ningún elemento: vacía si no hubo ventas, y entonces `favorites` va en `null`.

### Sus opciones

Las opciones de un renglón no son una entidad. Son un `@ElementCollection` dentro de `OrderLine`:

```java
@ElementCollection
@CollectionTable(name = "order_line_options", joinColumns = @JoinColumn(name = "line_id"))
@OrderColumn(name = "position")
private List<LineOption> options = new ArrayList<>();
```

`LineOption` es un `@Embeddable`: una clase sin id propio que vive dentro de otra. Hibernate guarda cada opción como una fila de `order_line_options` con el `line_id` de su renglón y su `position` en la lista.

Aunque no sea entidad, JPQL puede recorrerla con `JOIN`, igual que una relación `@OneToMany`:

```sql
SELECT new com.pedidosautomaticos.api.repository.stats.OptionChoice(
    op.groupName, op.optionName, SUM(l.quantity), SUM(INDEX(op)), COUNT(op))
FROM Order o JOIN o.lines l JOIN l.options op
WHERE o.shop.id = :shopId
  AND o.deliveryAt >= :from AND o.deliveryAt < :to
  AND o.status <> com.pedidosautomaticos.api.model.OrderStatus.CANCELLED
  AND l.productName = :productName
GROUP BY op.groupName, op.optionName
ORDER BY SUM(l.quantity) DESC, op.optionName
```

Se lee de adentro hacia afuera:

- `FROM Order o JOIN o.lines l JOIN l.options op` arma una fila por cada opción escogida, con su renglón y su pedido al lado. Un renglón de 12 cupcakes con sabor Chocolate y betún Queso crema produce dos filas.
- `GROUP BY op.groupName, op.optionName` junta las filas iguales: todas las de "Sabor: Chocolate" en un grupo.
- `SUM(l.quantity)` cuenta piezas, no renglones. Doce cupcakes de chocolate pesan 12, no 1.
- `INDEX(op)` es la posición de la opción en la lista, la columna de `@OrderColumn`. `SUM(INDEX(op))` y `COUNT(op)` sirven para sacar después la posición promedio de cada grupo.
- `ORDER BY SUM(l.quantity) DESC` pone primero las opciones con más piezas, sin importar su grupo.

La consulta regresa todas las opciones, no solo la ganadora de cada grupo. La ganadora y el orden de los grupos los resuelve Java:

```java
for (OptionChoice choice : choices) {
    favoriteOfGroup.putIfAbsent(choice.groupName(), choice);
    positionSum.merge(choice.groupName(), choice.positionSum(), Long::sum);
    times.merge(choice.groupName(), choice.times(), Long::sum);
}
```

Como las opciones llegan de más a menos piezas, la primera de cada grupo es la favorita. `putIfAbsent` guarda solo esa e ignora las demás. `merge` va sumando las posiciones y las veces de todas las opciones del grupo. Al final, los grupos se ordenan por `positionSum / times`, su posición promedio.

### Por qué el promedio y no la posición más baja

La primera versión ordenaba en SQL con `ORDER BY MIN(INDEX(op)), op.groupName, SUM(l.quantity) DESC`. Tenía dos fallas, y las dos salen cuando un pedido se salta un grupo:

- Un pastel sin sabor tiene `[Tamaño, Extras]`, así que su extra queda en la posición 1, la que el sabor ocupa en los demás. Con la posición más baja, Extras empataba con Sabor y, por orden alfabético, salía antes.
- `MIN(INDEX(op))` se calcula para cada opción, no para cada grupo. Un Topper en la posición 1 se ordenaba antes que unas Velas en la posición 2 aunque las Velas tuvieran más piezas, y `putIfAbsent` se quedaba con el Topper.

El promedio no se mueve tanto por un pedido suelto, y escoger la favorita solo por piezas evita la segunda falla. La prueba `losGruposVanEnSuOrdenAunqueUnPedidoSeSalteUno` arma justo ese caso.

Se podría escoger la ganadora en SQL con una función de ventana (`ROW_NUMBER() OVER (PARTITION BY group_name ORDER BY ...)`), pero JPQL no las tiene y habría que pasar a SQL nativo. Para unas cuantas filas, hacerlo en Java es más claro.

El porcentaje se redondea con `BigDecimal` y `RoundingMode.HALF_UP`, la misma regla que el cambio contra el periodo anterior. 24 de 42 piezas son 57.14 %, y queda en 57.

## 2. Las solicitudes: contar varias cosas en una consulta con CASE WHEN

Se quieren tres números de la misma tabla: cuántas llegaron, cuántas se aceptaron y cuántas se rechazaron. Se podrían hacer tres consultas con `COUNT` y un `WHERE` distinto cada una. Con `CASE WHEN` sale todo en una:

```sql
SELECT new com.pedidosautomaticos.api.repository.stats.RequestCounts(
    COUNT(r),
    SUM(CASE WHEN r.status = ...RequestStatus.ACCEPTED THEN 1 ELSE 0 END),
    SUM(CASE WHEN r.status = ...RequestStatus.REJECTED THEN 1 ELSE 0 END))
FROM OrderRequest r
WHERE r.shop.id = :shopId
  AND r.createdAt >= :from AND r.createdAt < :to
```

`CASE WHEN` es el `if` de SQL. Para cada fila vale 1 o 0 según su estado, y `SUM` cuenta los unos. Las que siguen sin responder no hacen falta en la consulta: son las que llegaron menos las aceptadas y las rechazadas.

Un detalle: si no llegó ninguna solicitud, `COUNT` regresa 0, pero `SUM` regresa `null`, porque no hubo nada que sumar. Por eso el record convierte los `null` en cero en su constructor compacto:

```java
public record RequestCounts(Long received, Long accepted, Long rejected) {

    public RequestCounts {
        accepted = accepted == null ? 0L : accepted;
        // ...
    }
}
```

Un constructor compacto es el de un record que no repite los parámetros entre paréntesis. Corre antes de guardar los campos, así que sirve para validar o corregir valores.

## 3. Los clientes: WITH, EXISTS y COUNT(*) FILTER

Esta es la única de las tres en SQL nativo:

```sql
WITH buyers AS (
    SELECT DISTINCT o.customer_name, o.customer_phone
    FROM orders o
    WHERE o.shop_id = :shopId
      AND o.delivery_at >= :from AND o.delivery_at < :to
      AND o.status <> 'CANCELLED'
)
SELECT COUNT(*) AS buyers,
       COUNT(*) FILTER (WHERE EXISTS (
           SELECT 1
           FROM orders p
           WHERE p.shop_id = :shopId
             AND p.delivery_at < :from
             AND p.status <> 'CANCELLED'
             AND p.customer_name = b.customer_name
             AND p.customer_phone = b.customer_phone)) AS repeaters
FROM buyers b
```

**`WITH`** (también se llama CTE, *common table expression*) le pone nombre a una consulta para usarla después como si fuera una tabla. Aquí `buyers` es la lista de clientes del periodo, cada uno una sola vez gracias a `DISTINCT`. Mariana con tres pedidos esta semana aparece una vez.

**`EXISTS (subconsulta)`** es verdadero si la subconsulta regresa al menos una fila. No importa qué columnas regrese, por eso dice `SELECT 1`. La subconsulta usa `b`, el cliente de afuera: es correlacionada, como la de `por-cobrar.md`. Para cada cliente, la base busca un pedido suyo entregado antes de `:from` y se detiene en cuanto encuentra el primero.

**`COUNT(*) FILTER (WHERE ...)`** cuenta solo las filas que cumplen la condición. Es una forma corta de `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`, pero existe solo en PostgreSQL y otras pocas bases, no en JPQL.

¿Por qué no JPQL? Por dos razones. JPQL no puede contar pares distintos: `COUNT(DISTINCT o.customerName, o.customerPhone)` no es válido. Tampoco tiene `WITH` ni `FILTER`. Se podría resolver trayendo la lista de clientes a Java, pero entonces se traerían cientos de filas para regresar dos números.

Una consulta nativa no puede regresar un record con `SELECT new`, porque eso es sintaxis de JPQL. Por eso `CustomerCounts` es una interfaz, como `BucketSales`:

```java
public interface CustomerCounts {
    long getBuyers();
    long getRepeaters();
}
```

Spring Data crea un objeto que, al llamar `getBuyers()`, lee la columna con alias `buyers`. Los alias de la consulta (`AS buyers`, `AS repeaters`) tienen que coincidir con los nombres de los getters.

### Qué significa "repite"

Repite quien tiene un pedido no cancelado entregado en cualquier fecha antes del periodo, no solo en el periodo anterior. Si la regla fuera "compró la semana pasada", casi nadie repetiría en una pastelería, donde la gente pide un pastel cada tantos meses. Un pedido cancelado no cuenta: alguien cuyo único pedido anterior se canceló es cliente nuevo. Las pruebas `separaLosClientesNuevosDeLosQueYaHabianComprado` (backend) y `separa los clientes nuevos de los que ya habían comprado` (frontend) revisan justo ese caso.

## Las pruebas

`StatsApiIntegrationTest` corre contra PostgreSQL de verdad con Testcontainers, porque `FILTER`, `WITH` y los `GROUP BY` los ejecuta la base. Cada prueba nueva arma los datos para probar una regla:

- En lo favorito, un pedido cancelado con 100 cupcakes de vainilla. Si se colara, vainilla ganaría.
- En las solicitudes, una que llegó la semana anterior. Aunque se haya aceptado, no cuenta en esta semana.
- En los clientes, Mariana con un pedido en noviembre (repite) y Ernesto con uno cancelado en noviembre (nuevo).

El modo muestra del frontend (`frontend/src/utils/stats.ts`) hace las mismas cuentas con los datos del navegador, y `stats.test.ts` usa los mismos casos. Si un día las dos versiones dan números distintos, una de las dos pruebas falla.
