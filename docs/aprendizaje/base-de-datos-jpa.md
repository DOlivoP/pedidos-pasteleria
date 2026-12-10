# Base de datos: Flyway, JPA y repositorios

Esta guía explica cómo se guardan los pedidos en PostgreSQL y cómo los lee Java. Usa los archivos de `backend/src/main/resources/db/migration/`, `model/` y `repository/`.

## Qué problema resuelve

Java trabaja con objetos (`Order`, con una lista de productos adentro) y PostgreSQL con tablas y filas. Hay que decidir cómo se ven esos objetos en tablas, crear las tablas de forma ordenada y poder leerlas y guardarlas sin escribir SQL para cada caso.

- **Flyway** crea y cambia las tablas.
- **JPA** dice cómo se corresponden clases y tablas.
- **Hibernate** es la librería que hace el trabajo de JPA: genera el SQL y arma los objetos.
- **Spring Data JPA** escribe los repositorios por ti.

## Flyway: el historial de la base

Cada cambio a la base es un archivo SQL con versión:

```
db/migration/
├── V1__create_shops_and_users.sql
└── V2__create_orders.sql
```

Al arrancar, Flyway revisa la tabla `flyway_schema_history`, ve qué versiones ya se aplicaron y corre las que faltan, en orden. Es como Git para la base: todos los que corren el proyecto terminan con las mismas tablas.

Reglas:

- **Una migración aplicada no se edita.** Flyway guarda un *checksum* de cada archivo y, si cambia, la app no arranca. Para corregir algo se escribe `V3__...`.
- Por eso `ddl-auto=validate`: Hibernate no toca las tablas, solo revisa que coincidan con las entidades.

## SQL que aparece en V2

```sql
CREATE TABLE payments (
    id          UUID           PRIMARY KEY,
    order_id    UUID           NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    amount      NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    ...
);
CREATE INDEX payments_order_idx ON payments (order_id);
```

- `PRIMARY KEY`: identifica cada fila; no se repite ni puede ser nulo.
- `REFERENCES orders (id)`: una *llave foránea*. PostgreSQL no deja guardar un pago de un pedido que no existe.
- `ON DELETE CASCADE`: si se borra el pedido, se borran sus pagos.
- `NUMERIC(10, 2)`: hasta 10 dígitos, 2 de ellos decimales. Es exacto, a diferencia de `float`.
- `CHECK (...)`: una regla que cada fila debe cumplir. La base la revisa aunque el código tenga un error.
- `CREATE INDEX`: una estructura que hace rápida la búsqueda por esa columna, como el índice de un libro. PostgreSQL crea uno solo para la llave primaria; las llaves foráneas necesitan el suyo.

El índice `orders (shop_id, delivery_at)` es compuesto. Sirve para la consulta más común, "los pedidos de esta pastelería entre estas fechas", porque los datos quedan ordenados primero por pastelería y luego por fecha.

## Entidades: clases que son tablas

```java
@Entity
@Table(name = "orders")
public class Order {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "total_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalPrice;

    protected Order() {}   // JPA lo usa para crear el objeto al leer
}
```

- `@Entity`: cada objeto es una fila.
- `@Id` y `@GeneratedValue`: la llave primaria, que Hibernate genera al guardar.
- `@Column`: el nombre y las reglas de la columna. Sin ella, Hibernate usa el nombre del campo.
- El constructor `protected` sin argumentos es obligatorio para JPA. El constructor público es el que usa el código, y obliga a pasar lo necesario.

Las entidades no tienen *setters* para todo. Se cambian con métodos que dicen qué pasa (`addPayment`, `changeStatus`), y las listas se regresan como copias de solo lectura. Así ninguna otra clase puede meter un producto sin pasar por `addItem`, que es quien pone su posición.

### Embebibles: una clase, columnas en otra tabla

```java
@Embeddable
public class Customer {
    @Column(name = "customer_name") private String name;
    @Column(name = "customer_phone") private String phone;
    @Enumerated(EnumType.STRING) private Channel channel;
}

// En Order:
@Embedded private Customer customer;
```

En Java el cliente es su propio objeto, pero no tiene tabla ni id: sus campos son columnas de `orders`. Sirve para agrupar datos que siempre van juntos.

### Enums

`@Enumerated(EnumType.STRING)` guarda `"IN_PERSON"`. La otra opción, `ORDINAL`, guarda la posición (`2`): si alguien agrega un valor en medio del enum, todos los datos viejos pasan a significar otra cosa sin que nada falle.

## Relaciones

| Anotación | Significado | En el proyecto |
|---|---|---|
| `@ManyToOne` | Muchos de estos pertenecen a uno | Muchos pedidos son de una pastelería |
| `@OneToMany` | Uno tiene muchos | Un pedido tiene muchos productos |
| `@ElementCollection` | Una lista de valores sin id propio | Los pisos de un pastel, los extras |

```java
@ManyToOne(fetch = FetchType.LAZY, optional = false)
@JoinColumn(name = "shop_id", nullable = false)
private Shop shop;
```

`@JoinColumn` dice qué columna guarda la llave foránea.

**`LAZY` y `EAGER`.** Con `LAZY`, Hibernate no lee la pastelería al cargar el pedido; pone un objeto "de reemplazo" (un *proxy*) y hace la consulta solo si alguien llama a `getShop().getName()`. Con `EAGER` la lee siempre. En `@ManyToOne` el valor por defecto es `EAGER`, y casi siempre conviene cambiarlo a `LAZY` para no traer datos que nadie usa.

```java
@OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
@JoinColumn(name = "order_id", nullable = false)
@OrderBy("position")
private List<OrderItem> items = new ArrayList<>();
```

- `cascade = ALL`: al guardar o borrar el pedido, se guardan o borran sus productos. No hace falta un repositorio de productos.
- `orphanRemoval = true`: si un producto se quita de la lista, se borra de la base.
- `@OrderBy("position")`: al leer, los ordena por esa columna.

## Herencia: tres productos, una tabla

```java
@Entity
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "kind")
public abstract class OrderItem { ... }

@Entity @DiscriminatorValue("CAKE")
public class CakeItem extends OrderItem { ... }
```

Al guardar un `CakeItem`, Hibernate escribe `kind = 'CAKE'`. Al leer, ve `kind` y crea la clase correcta. Por eso la prueba puede preguntar `isInstanceOf(CakeItem.class)`.

`FlavoredItem` es una clase intermedia y abstracta: junta lo que comparten cupcakes e individuales (cantidad, sabor y relleno), sin repetir código.

Las otras estrategias son `JOINED` (una tabla por clase, unidas con `JOIN`) y `TABLE_PER_CLASS` (una tabla completa por cada clase concreta). `SINGLE_TABLE` es la más rápida de leer; su costo son las columnas vacías, que aquí controla la regla `CHECK`.

## Repositorios

```java
public interface OrderRepository extends JpaRepository<Order, UUID> {
    Optional<Order> findByIdAndShopId(UUID id, UUID shopId);
}
```

Es solo una interfaz. Al arrancar, Spring crea una clase que la implementa:

- `JpaRepository` ya trae `save`, `findById`, `findAll`, `delete` y otros.
- Un método con nombre como `findByIdAndShopId` se convierte en `WHERE id = ? AND shop_id = ?`. Spring lo lee: `find`, `By`, el campo `Id`, `And`, el campo `ShopId` (el `id` de `shop`).
- Si el nombre quedaría demasiado largo, se escribe la consulta con `@Query` en **JPQL**:

```java
@Query("""
        SELECT o FROM Order o
        WHERE o.shop.id = :shopId AND o.deliveryAt >= :from AND o.deliveryAt < :to
        ORDER BY o.deliveryAt
        """)
List<Order> findDeliveriesBetween(...);
```

JPQL se parece a SQL, pero habla de clases y campos (`Order`, `o.deliveryAt`), no de tablas y columnas (`orders`, `delivery_at`). Hibernate lo traduce.

`Optional<Order>` dice "puede no haber resultado". Obliga a quien llama a decidir qué hacer si no existe, en lugar de recibir un `null` por sorpresa.

## El contexto de persistencia

Hibernate guarda en memoria las entidades que leyó o guardó durante una transacción. Es el *contexto de persistencia*, y explica tres cosas:

- **Los cambios se guardan solos.** Si cargas un pedido y llamas a `changeStatus`, al terminar la transacción Hibernate compara con lo que leyó y escribe el `UPDATE`. A esto se le llama *dirty checking*.
- **No todo va a la base de inmediato.** `save` puede esperar; `flush` obliga a escribir. Por eso las pruebas usan `saveAndFlush` cuando esperan un error de la base.
- **Leer dos veces el mismo id no consulta dos veces.** La segunda vez lo da de la memoria. Por eso las pruebas llaman a `clear()` antes de leer: así sí va a PostgreSQL y comprueba lo que de verdad se guardó.

## Bloqueo optimista

```java
@Version
private long version;
```

Cada `UPDATE` que genera Hibernate se ve así:

```sql
UPDATE orders SET design = ?, version = 4 WHERE id = ? AND version = 3
```

Si otra persona ya guardó, la versión en la base es 4, el `WHERE` no encuentra la fila y Hibernate lanza un error. Spring lo convierte en `ObjectOptimisticLockingFailureException`. En la Fase 9, la API responderá 409 Conflict con un mensaje para que la persona recargue el pedido.

## Testcontainers

```java
@Bean
@ServiceConnection
PostgreSQLContainer postgres() {
    return new PostgreSQLContainer("postgres:18-alpine");
}
```

Al correr las pruebas, Testcontainers arranca un PostgreSQL en Docker y `@ServiceConnection` le pasa a Spring sus datos de conexión. Flyway aplica las migraciones y las pruebas corren contra una base igual a la real. Al terminar, el contenedor se borra.

Probar contra una base en memoria como H2 sería más rápido, pero H2 no es PostgreSQL: no entiende igual los `CHECK`, `TIMESTAMPTZ` o las expresiones regulares, y una prueba podría pasar con H2 y fallar en producción.

## Conceptos de Java y Spring que aparecieron

| Concepto | Dónde |
|---|---|
| Clases abstractas y herencia | `OrderItem`, `FlavoredItem`, `CakeItem` |
| `protected` | Constructores para JPA y para las subclases |
| Visibilidad de paquete | `OrderItem.setPosition` solo lo llama `Order`, que está en el mismo paquete |
| Métodos de fábrica estáticos | `Delivery.pickup()`, `Delivery.toAddress(...)` |
| `BigDecimal` | Dinero exacto, con `reduce(BigDecimal.ZERO, BigDecimal::add)` para sumar |
| `Instant` y `ZoneId` | Un momento exacto y la zona horaria de la pastelería |
| Streams | `payments.stream().map(...).reduce(...)` en `paidSoFar` |
| `Optional` | Resultados que pueden no existir |
| `List.copyOf` | Copias de solo lectura de las listas |
| Bloques de texto (`"""`) | La consulta JPQL en varias líneas |
| `@DataJpaTest` y transacciones que se deshacen | Cada prueba empieza con la base limpia |
