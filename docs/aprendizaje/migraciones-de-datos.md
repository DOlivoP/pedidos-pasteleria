# Migraciones que cambian datos

Esta guía explica la migración `V9__remove_individual_and_decoration.sql` y su prueba, `RemoveIndividualMigrationTest`. Hasta la Fase 17, las migraciones solo creaban tablas o agregaban columnas. V9 es la primera que borra datos que ya existen en producción.

## Qué problema resuelve

La app dejó de ofrecer el pastel individual y el nivel de decoración. En el código basta con borrar clases y campos, pero la base de producción todavía tiene:

- filas en `order_items` con `kind = 'INDIVIDUAL'`;
- columnas `decoration` en `orders` y `catalog_models`, y precios de decoración en `price_lists`;
- solicitudes y modelos con individuales y `"decoration"` dentro de su JSON.

Si solo se cambia el código, Hibernate falla al arrancar. Con `ddl-auto=validate`, revisa que cada entidad coincida con su tabla. Una columna `NOT NULL` que la entidad ya no llena haría fallar cada `INSERT`, y una fila `INDIVIDUAL` sin clase que la represente rompería la lectura del pedido.

## Por qué una migración nueva y no editar la vieja

Flyway guarda en `flyway_schema_history` un checksum (una huella numérica) de cada archivo que ya corrió. Si editas `V2__create_orders.sql` para quitar `INDIVIDUAL`, el checksum cambia y la API se niega a arrancar:

```
Migration checksum mismatch for migration version 2
```

Además, editar V2 no cambiaría nada en producción, porque V2 ya corrió ahí. Los cambios siempre van hacia adelante, en un archivo nuevo.

## El orden dentro de la migración

Una migración corre dentro de una transacción. Si una línea falla, PostgreSQL deshace todas las anteriores y Flyway marca la versión como fallida. Por eso el orden importa: hay que borrar primero lo que depende de otra cosa.

```sql
-- 1. Lo que no depende de nada: las líneas de pedido.
DELETE FROM order_items WHERE kind = 'INDIVIDUAL';

-- 2. Los pedidos que se quedaron vacíos. Antes, sus solicitudes aceptadas,
--    porque order_requests.order_id apunta a orders.
DELETE FROM order_requests WHERE order_id IN (SELECT id FROM empty_orders);
DELETE FROM orders WHERE id IN (SELECT id FROM empty_orders);

-- 3. Al final, las columnas.
ALTER TABLE orders DROP COLUMN decoration;
```

Si se borraran los pedidos antes que sus solicitudes, PostgreSQL rechazaría el `DELETE`, porque la llave foránea `order_requests.order_id` dejaría de apuntar a algo.

`empty_orders` es una tabla temporal (`CREATE TEMPORARY TABLE ... ON COMMIT DROP`). Guarda la lista de pedidos vacíos una sola vez para usarla en tres sentencias, y desaparece al terminar la transacción.

## Restricciones con nombre

El `CHECK` de `kind` se escribió en V2 dentro de la columna, sin nombre:

```sql
kind VARCHAR(20) NOT NULL CHECK (kind IN ('CAKE', 'CUPCAKE', 'INDIVIDUAL')),
```

PostgreSQL le pone uno solo: `<tabla>_<columna>_check`, o sea `order_items_kind_check`. Con ese nombre, V9 la borra y la crea de nuevo sin `INDIVIDUAL`. Desde ahí, la base misma rechaza un individual aunque un error en Java intentara guardarlo.

## Editar JSON dentro de PostgreSQL

Las solicitudes y los modelos guardan sus productos en una columna `jsonb`. PostgreSQL puede cambiar ese JSON sin sacarlo a Java:

```sql
UPDATE order_requests
SET content = jsonb_set(content - 'decoration', '{items}',
        jsonb_path_query_array(content -> 'items', '$[*] ? (@.kind != "individual")'));
```

Leído por partes:

- `content -> 'items'` saca la lista de productos.
- `jsonb_path_query_array(..., '$[*] ? (@.kind != "individual")')` se queda con los productos cuyo `kind` no es `individual`. Es como un `filter` de JavaScript.
- `content - 'decoration'` quita la llave `decoration` del objeto.
- `jsonb_set(objeto, '{items}', lista)` pone la lista filtrada en lugar de la original.

En JavaScript sería:

```js
const { decoration, ...rest } = content
content = { ...rest, items: content.items.filter((i) => i.kind !== 'individual') }
```

## Las fotos de lo que se borra

Cada pedido, solicitud y modelo tiene fotos en Backblaze. Una migración SQL no puede borrar archivos de otro servicio, pero sí puede marcarlos:

```sql
UPDATE photos SET attached = false WHERE id IN (...);
```

La limpieza de fotos (`PhotoCleanupJob`) ya borra las que tienen `attached = false` y más de un día de creadas. Estas fotos son viejas, así que se borran la siguiente vez que corra. La migración reutiliza un mecanismo que ya existía en lugar de inventar otro.

## Cómo se prueba

`RemoveIndividualMigrationTest` no levanta Spring. Usa tres piezas:

1. **Testcontainers** arranca un PostgreSQL 18 en Docker, la misma versión que producción. H2 no serviría: no tiene `jsonb` ni `jsonb_path_query_array`.
2. **Flyway como librería**, sin Spring Boot. `target("8")` corre solo hasta V8:

   ```java
   Flyway.configure().dataSource(dataSource).target("8").load().migrate();
   ```

3. **JdbcTemplate**, que corre SQL directo. Las entidades de Java ya no tienen `decoration`, así que no sirven para crear los datos de antes de V9.

Cada prueba hace lo mismo: base vacía, migrar a V8, insertar casos con SQL, migrar a la última versión y revisar con consultas qué quedó. Los casos son los que pueden salir mal: un pedido solo con individuales y su solicitud aceptada, un pedido mixto, solicitudes y modelos con JSON de cada tipo, y que la base rechace un individual nuevo.

`@Testcontainers` y `@Container` son de JUnit 5: el contenedor `static` se crea una vez para toda la clase y se tira al final. Para empezar cada prueba con la base vacía, se usa `flyway.clean()`, que borra todas las tablas. `cleanDisabled(false)` lo permite solo aquí; en producción `clean` está apagado para que nadie borre la base por accidente.

## Conceptos que aparecieron

- **Checksum de Flyway**: por qué una migración aplicada no se edita.
- **Transacción en una migración**: o corre completa o no cambia nada.
- **Llaves foráneas y orden de borrado**: primero lo que apunta, después lo apuntado.
- **Restricciones con nombre automático** en PostgreSQL.
- **Funciones de `jsonb`**: `->`, `-`, `jsonb_set` y `jsonb_path_query_array`.
- **Flyway con `target`** para probar una migración a partir de una versión anterior.
- **`JdbcTemplate`**: SQL directo desde Java, sin entidades.
- **Contrato entre app y API**: si cambia la forma del JSON, las dos se publican juntas.
