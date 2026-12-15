# Productos con opciones: tablas hijas, copias en el pedido y una migración que convierte datos

Esta guía explica cómo la lista de precios fija se volvió productos que define cada pastelería. Los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`:

- Modelo: `model/Product.java`, `model/OptionGroup.java`, `model/ProductOption.java`, `model/OrderLine.java` y `model/LineOption.java`.
- Servicios: `service/ProductService.java`, `service/LinePricing.java` y `service/OrderService.java` (el método `lines`).
- Migración: `V13__create_products.sql`, con su prueba en `db/ProductMigrationTest.java`.
- Pruebas de la API: `controller/ProductApiIntegrationTest.java`.

La decisión 30 de `docs/decisiones.md` cuenta el porqué. Esta guía cuenta cómo funciona.

## Qué problema resuelve

Antes, el código sabía que existían pasteles y cupcakes. Un pastel tenía forma, personas, pisos con sabor y relleno; un cupcake tenía cantidad, sabor y relleno. El precio salía de una fórmula en `QuoteCalculator`. Una pastelería que vende galletas o pays no tenía dónde capturarlos.

Ahora el código solo sabe que hay productos con grupos de opciones. "Tamaño", "Sabor del pan" o "Relleno" son datos que escribe la pastelería, no clases de Java.

## El recorrido completo

1. Ana crea "Galletas decoradas" con precio base $25 y un grupo "Diseño" (opcional, varias opciones): "Con nombre" +$5 y "Con foto" +$15. La app manda `POST /api/products`.
2. `ProductService.create` revisa las reglas de los grupos y guarda el producto. Hibernate inserta una fila en `products`, una en `option_groups` y dos en `product_options`, porque el producto guarda sus grupos en cascada.
3. Luis captura un pedido de 20 galletas con nombre. La app manda el renglón `{ productId, quantity: 20, optionIds: [id de "Con nombre"] }`.
4. `LinePricing` busca el producto, revisa las opciones y calcula: $25 + $5 = $30 por pieza. Crea un `OrderLine` con la copia "Galletas decoradas", "Diseño: Con nombre +$5" y $30.
5. Una semana después Ana sube las galletas a $28. El pedido de Luis sigue diciendo $30 por pieza, porque el renglón tiene su propia copia.
6. Luis abre el pedido para cambiar la hora. La app manda el renglón como `{ keepLineId }`, y el servidor lo deja como estaba.

## Tres tablas para un producto

```
products          option_groups              product_options
--------          -------------              ---------------
id                id                         id
shop_id           product_id  → products     group_id → option_groups
name              name                       name
base_price        required                   price
visible           multiple                   position
position          sets_price
                  position
```

Un producto tiene muchos grupos y un grupo tiene muchas opciones. En SQL eso se escribe con una llave foránea en la tabla "hija" que apunta a la "madre".

En Java, el producto tiene una lista de grupos:

```java
@OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
@JoinColumn(name = "product_id", nullable = false)
@OrderBy("position")
private List<OptionGroup> groups = new ArrayList<>();
```

Cada anotación hace una cosa:

- `@OneToMany`: un producto, muchos grupos.
- `cascade = CascadeType.ALL`: lo que le pase al producto le pasa a sus grupos. Al guardar el producto se guardan sus grupos, y al borrarlo se borran.
- `orphanRemoval = true`: un grupo que se quita de la lista se borra de la base. Sin esto, Hibernate intentaría dejarlo sin producto, y como `product_id` es `NOT NULL`, fallaría.
- `@JoinColumn(name = "product_id", nullable = false)`: la columna que une las dos tablas está en `option_groups`. Así el grupo no necesita un campo `product`.
- `@OrderBy("position")`: Hibernate trae los grupos ordenados con `ORDER BY position`.

`OptionGroup` tiene la misma relación con sus opciones. Como la cascada se encadena, guardar un producto guarda sus grupos y las opciones de cada grupo.

### Editar sin perder los ids

Un modelo del catálogo guarda los ids de las opciones que lleva, por ejemplo "20 personas" y "Chocolate". Si editar el producto borrara todas las opciones y creara otras, los modelos apuntarían a ids que ya no existen.

Por eso el formulario manda el id de cada grupo y opción que ya existía, y `Product.replaceGroups` los reutiliza:

```java
for (GroupDraft draft : drafts) {
    OptionGroup group = draft.id() == null ? new OptionGroup() : findGroup(draft.id()).orElseThrow();
    group.update(draft.name(), draft.required(), draft.multiple(), draft.setsPrice(), next.size(), draft.options());
    next.add(group);
}
groups.clear();
groups.addAll(next);
```

Un grupo sin id es nuevo. Uno con id se busca dentro del mismo producto y se actualiza. Los que no vienen se quedan fuera de la lista nueva y `orphanRemoval` los borra.

Se vacía y se vuelve a llenar la misma lista (`clear` y `addAll`) en lugar de asignar una lista nueva (`groups = next`). Hibernate envuelve esa lista en una colección suya que anota los cambios. Si se reemplaza por otra, pierde la pista de qué quitar.

Antes de llegar aquí, `ProductService` revisa que cada id sea de ese producto. Sin esa revisión, alguien podría mandar el id de una opción de otro producto (o de otra pastelería) y "moverla".

## Una sola regla de precios: `LinePricing`

Los pedidos, las solicitudes del link, el catálogo y el servidor MCP necesitan calcular el precio de un renglón. Si cada uno tuviera su copia de la regla, tarde o temprano una se quedaría atrás. Todos llaman a `LinePricing.choose`:

```java
BigDecimal unit = product.getBasePrice();
BigDecimal added = BigDecimal.ZERO;
for (OptionGroup group : product.getGroups()) {
    List<ProductOption> picked = ...; // las opciones de este grupo que vienen en la petición
    // una sola opción si el grupo no es múltiple; al menos una si es obligatorio
    for (ProductOption option : picked) {
        if (group.isSetsPrice()) {
            unit = option.getPrice();          // el tamaño reemplaza el precio base
        } else {
            added = added.add(option.getPrice()); // los extras se suman
        }
    }
}
```

Al final revisa que todas las opciones pedidas se hayan encontrado. Si llegó un id que no es de ningún grupo del producto, responde "Una de las opciones ya no existe". Casi siempre es una pantalla vieja: alguien editó el producto mientras otra persona capturaba el pedido.

El parámetro `complete` existe por el catálogo. Un modelo puede dejar el tamaño sin escoger para que el cliente lo elija, así que el catálogo llama a `choose(..., false)` y no exige los grupos obligatorios. Un pedido llama con `true`.

`BigDecimal` es inmutable: `added.add(x)` no cambia `added`, regresa un número nuevo. Por eso se escribe `added = added.add(...)`. Si se olvida la asignación, el precio no cambia y el compilador no avisa.

## El renglón guarda una copia

```java
@Entity
@Table(name = "order_lines")
public class OrderLine {
    private UUID productId;       // puede quedar en null si el producto se borra
    private String productName;   // copia
    private int quantity;
    private BigDecimal unitPrice; // copia; null en pedidos migrados

    @ElementCollection
    @CollectionTable(name = "order_line_options", joinColumns = @JoinColumn(name = "line_id"))
    @OrderColumn(name = "position")
    private List<LineOption> options = new ArrayList<>();
}
```

`LineOption` es un `@Embeddable`, no una entidad. No tiene id propio ni vida fuera de su renglón: es un valor, como una dirección dentro de un cliente. `@ElementCollection` guarda la lista en su propia tabla, y `@OrderColumn` anota la posición de cada una para que regresen en el mismo orden.

¿Por qué no `@OneToMany` como en los grupos? Porque nadie apunta a una opción de un renglón. Las opciones de un producto sí tienen id porque los modelos del catálogo y los renglones las apuntan. Las de un renglón son solo una foto de lo que se escogió.

La columna `option_id` de `order_line_options` no tiene llave foránea a propósito. Si la pastelería borra la opción "Velas", el renglón tiene que seguir diciendo "Velas, $30".

### Editar un pedido sin cambiarle los precios

`OrderService.lines` recibe dos tipos de renglón:

- `{ keepLineId }`: un renglón que no cambió. Se busca dentro del mismo pedido y se conserva tal cual.
- `{ productId, quantity, optionIds }`: uno nuevo o cambiado, que pasa por `LinePricing` con los precios de hoy.

El renglón se busca dentro del pedido (`order.findLine`), no en toda la base. Si se buscara por id en toda la tabla, alguien podría mandar el id de un renglón de otro pedido, quizá de otra pastelería, y copiar sus precios viejos.

## La migración V13: convertir en lugar de borrar

La app ya tenía datos: listas de precios, pedidos con pasteles por persona y pisos, solicitudes con su contenido en JSON y modelos del catálogo. Una migración que solo crea tablas nuevas habría dejado todo eso huérfano.

V13 trabaja en este orden, todo dentro de una transacción:

1. Crea las tablas nuevas.
2. Lee la lista de precios de cada pastelería en tablas temporales (`CREATE TEMPORARY TABLE ... ON COMMIT DROP AS SELECT`). Una pastelería que nunca guardó la suya recibe los precios por defecto.
3. Crea los tres productos de cada pastelería con sus grupos y opciones. El pastel por persona se vuelve tamaños fijos: 20 personas a $45 por persona da una opción "20 personas" de $900.
4. Convierte cada `order_items` viejo en un `order_lines` con el mismo id. Las opciones se escriben como copia: "Tamaño: 20 personas", "Sabor del pan: Chocolate". Un pastel de dos pisos queda como "Piso 1, sabor" y "Piso 2, sabor".
5. Reescribe el JSON de las solicitudes con `jsonb_build_object` para que tenga la forma nueva.
6. Pone el `product_id` a cada modelo del catálogo y convierte su contenido en ids de opciones.
7. Borra las tablas viejas.

Si cualquier paso falla, PostgreSQL deshace todo y la base queda como estaba, porque en PostgreSQL también los `CREATE` y `DROP` entran en la transacción. En MySQL, por ejemplo, cada cambio de esquema se confirma solo y una falla a la mitad deja la base a medias.

Las tablas temporales se borran solas al terminar la transacción (`ON COMMIT DROP`). Sirven para que los pasos siguientes busquen "el id del grupo Tamaño del Pastel redondo de esta pastelería" sin repetir la misma consulta en cada `INSERT`. La función `pg_temp.option_id` hace esa búsqueda por nombre y se borra al final.

### Probarla con datos de antes

`ProductMigrationTest` usa la misma idea que la prueba de paletas: Flyway con `target("12")` crea la base como estaba antes, la prueba inserta datos del formato viejo con SQL, y después corre la migración completa. Luego revisa el resultado con consultas, por ejemplo que el pedido de un pastel de dos pisos tenga sus cuatro opciones en orden.

Además de las pruebas, la migración se corrió sobre una copia de la base de desarrollo (`createdb -T`), con la API apuntando a esa copia. Hibernate validó el esquema al arrancar (`ddl-auto=validate`), y los pedidos viejos se pudieron abrir y editar.

## Pruebas

- `ProductApiIntegrationTest`: crear con grupos en orden, editar conservando ids, rechazar ids de otro producto, las reglas del grupo que define el precio, nombres repetidos (409) y borrar un producto con sus modelos y fotos.
- `ProductMigrationTest`: los datos de antes llegan bien a las tablas nuevas.
- `OrderApiIntegrationTest` y `OrderServiceTest`: `keepLineId`, renglones repetidos y renglones de otro pedido.
- `RequestApiIntegrationTest`: el link calcula el precio con los productos y suma el envío de la pastelería; un producto oculto no se puede pedir.
- `McpServerIntegrationTest`: `list_products`, y que `quote_order` reciba productos y opciones por nombre.

## Conceptos de Java y Spring que aparecieron

- **`@OneToMany` con `@JoinColumn`** del lado de la madre, sin campo de regreso en la hija.
- **`cascade` y `orphanRemoval`**: qué hace cada uno y por qué se necesitan juntos.
- **Colecciones de Hibernate**: por qué se cambia el contenido de la lista y no la lista.
- **`@ElementCollection` y `@Embeddable`** para valores sin identidad propia, con `@OrderColumn` para el orden.
- **`ON DELETE SET NULL`**: el renglón conserva su copia aunque el producto se borre.
- **`BigDecimal` inmutable**: `a = a.add(b)`.
- **Records anidados** (`Product.GroupDraft`, `ProductResponse.Group`) para pasar datos entre capas sin exponer entidades.
- **Migraciones de datos con tablas temporales** y funciones `pg_temp`, dentro de una transacción.
- **Validar en Java lo que en SQL sería incómodo**: "solo un grupo define el precio" necesitaría un índice parcial, que no se puede diferir, o una restricción `EXCLUDE` diferible.
