# Paletas de colores: un enum, una migración de datos y variables CSS

Esta guía explica cómo la marca de cada pastelería pasó de un color libre a una de cuatro paletas. Del lado de la API, los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`: `model/Palette.java`, `model/Shop.java` y `service/ShopService.java`; la migración es `V12__replace_brand_color_with_palette.sql` y su prueba `db/PaletteMigrationTest.java`. Del lado de la app, en `frontend/src/`: `config/palettes.ts`, `config/applyBrand.ts` y `components/BrandForm.tsx`.

La guía anterior, `marca-por-pasteleria.md`, cuenta cómo era el color libre. Esta explica qué cambió y por qué.

## Qué problema resuelve

Con un color libre había dos problemas. El primero: la API tenía que medir el contraste de cada color con texto blanco y rechazar los claros. El segundo: solo el color principal cambiaba. El fondo, los bordes y el texto secundario eran los mismos grises para todas, y el rediseño necesita que una pastelería se vea cálida (Caramelo) y otra fresca (Pistache).

Una paleta resuelve los dos. Define los dieciocho colores de la app y se mide una sola vez, al diseñarla, con una prueba que revisa cada par de texto y fondo.

## El recorrido completo

1. Ana abre Ajustes > Personalizar y toca la tarjeta de Mora. La vista previa de arriba se pinta con Mora; el resto de la pantalla no cambia todavía.
2. Presiona Guardar. La app manda `PUT /api/shop/brand` con `"palette": "mora"`.
3. `ShopService.updateBrand` convierte `"mora"` en `Palette.MORA` y lo guarda. Si llega `"limon"`, responde 400.
4. La API regresa la marca con `"palette": "mora"`. `BrandProvider` llama a `applyBrand`, que pone los colores de Mora en las variables CSS, y toda la app cambia.
5. Un cliente abre el link. `GET /api/public/shops/{slug}` trae `"palette": "mora"` y el formulario se pinta igual.

## La API: un enum en lugar de un texto

```java
public enum Palette {
    FRESA,
    PISTACHE,
    MORA,
    CARAMELO;

    public static final Palette DEFAULT = FRESA;
}
```

Un `enum` es un tipo con una lista cerrada de valores. Si `Shop` guardara la paleta como `String`, cualquier parte del código podría escribir `"Mora"`, `"MORA"` o `"mora "`. Con el enum, el compilador solo acepta los cuatro valores, y un error de dedo no compila.

En la entidad:

```java
@Enumerated(EnumType.STRING)
@Column(nullable = false, length = 20)
private Palette palette = Palette.DEFAULT;
```

`@Enumerated(EnumType.STRING)` le dice a Hibernate que guarde el nombre (`"MORA"`). La otra opción, `EnumType.ORDINAL`, guarda la posición (0, 1, 2, 3). Es más corta, pero si alguien agrega una paleta en medio de la lista, todas las filas guardadas cambian de significado sin que nadie lo note. Con el nombre, reordenar el enum no rompe nada.

### Del JSON al enum

La app manda la paleta en minúsculas, como todos los enums de la API. `ApiEnums` hace la conversión en los dos sentidos:

```java
Palette palette = ApiEnums.fromApi(Palette.class, input.palette().trim(), "la paleta");
// ...
ApiEnums.toApi(shop.getPalette())   // "mora"
```

`fromApi` recibe `Palette.class`, el objeto que representa la clase en tiempo de ejecución. Con él busca el valor cuyo nombre coincide y, si no existe, lanza `InvalidRequestException` con el mensaje "No se reconoce la paleta". Así el mismo método sirve para cualquier enum: es un método genérico (`<E extends Enum<E>>`).

`BrandInput` declara la paleta como `String` y no como `Palette`. Si fuera `Palette`, Jackson intentaría convertirla al leer el JSON y, con un valor desconocido, respondería con el error genérico de JSON mal formado. Como texto, el servicio da un mensaje claro.

## La migración: cambiar datos, no solo columnas

Las migraciones anteriores casi siempre agregaban tablas o columnas. V12 además mueve datos:

```sql
ALTER TABLE shops
    ADD COLUMN palette VARCHAR(20) NOT NULL DEFAULT 'FRESA'
        CONSTRAINT shops_palette_valid CHECK (palette IN ('FRESA', 'PISTACHE', 'MORA', 'CARAMELO'));

UPDATE shops
SET palette = CASE primary_color
    WHEN '#15803d' THEN 'PISTACHE'
    WHEN '#1d4ed8' THEN 'MORA'
    ...
    ELSE 'FRESA'
END;

ALTER TABLE shops DROP COLUMN primary_color;
```

El orden importa. Primero se agrega la columna nueva, luego se llena leyendo la vieja y al final se borra la vieja. `CASE` es el `switch` de SQL: compara `primary_color` con cada `WHEN` y regresa el valor del primero que coincide, o el de `ELSE`.

Flyway corre cada migración dentro de una transacción. Si el `UPDATE` fallara a la mitad, PostgreSQL deshace también el `ALTER TABLE`, y la tabla queda como estaba. PostgreSQL permite cambios de estructura dentro de una transacción; MySQL no, y ahí una migración que falla a la mitad deja la base a medias.

### Probar una migración con datos

Las pruebas de integración arrancan con la base vacía, así que nunca verían una pastelería con un color viejo. `PaletteMigrationTest` hace lo mismo que la prueba de V9: lleva la base hasta V11, crea pastelerías con colores y después corre V12.

```java
flyway("11").migrate();                       // la base como estaba antes
UUID verde = shop("verde", "#15803d");        // datos con el formato viejo
flyway(null).migrate();                       // corre V12
assertThat(palette(verde)).isEqualTo("PISTACHE");
```

`target("11")` le dice a Flyway que se detenga en esa versión. La prueba no levanta Spring: solo PostgreSQL en Testcontainers, Flyway y SQL directo con `JdbcTemplate`. Es más rápida y prueba exactamente el SQL, sin entidades de por medio.

## La app: dieciocho variables en lugar de una

Antes, `index.css` calculaba los tonos a partir de una sola variable con `color-mix`. Ahora cada color tiene su variable, y `applyBrand` las pone todas:

```ts
export function applyBrand(value: { palette: PaletteId } = brand, root = document.documentElement) {
  const { colors } = getPalette(value.palette)
  for (const token of Object.keys(colors) as (keyof PaletteColors)[]) {
    root.style.setProperty(cssVariable(token), colors[token])
  }
}
```

`cssVariable('inkMuted')` regresa `--color-ink-muted`, el nombre que Tailwind usa para la clase `text-ink-muted`. Los valores de `index.css` son los de Fresa y solo se ven el instante en que el JavaScript todavía no carga.

La vista previa de Personalizar usa las mismas variables, pero en el `style` de su propia caja. Las variables CSS se heredan: lo que está dentro de la caja lee Mora y lo de afuera sigue con la paleta guardada.

### Un navegador que guardó un color

El modo muestra y la copia de la marca guardan la pastelería en `localStorage`. Un navegador que usó la app antes del cambio tiene `primaryColor` y no `palette`. `readStoredShop` y `readCachedBrand` lo convierten con `paletteFromLegacyColor`, que repite el `CASE` de la migración. Sin esto, ese navegador mandaría una paleta vacía al guardar.

## Pruebas

| Prueba | Qué revisa |
|---|---|
| `PaletteMigrationTest` | Cada color viejo pasa a su paleta, el verde por defecto y uno desconocido quedan en Fresa, la columna vieja desaparece y la base rechaza una paleta que no existe |
| `ShopBrandApiIntegrationTest` | Una pastelería nueva tiene Fresa, guardar Mora y verla en el link, y el 400 de una paleta desconocida o de un color como los de antes |
| `palettes.test.ts` | Cada texto sobre cada fondo de las cuatro paletas pasa AA (4.5), los bordes de controles pasan 3 y el texto blanco se lee sobre el botón |
| `applyBrand.test.ts` | Que los colores lleguen a las variables que lee Tailwind |
| `shopService.test.ts` | El modo muestra con paletas y el navegador que guardaba un color |

## Conceptos de Java y Spring que aparecieron

- **`enum`** y una constante `static final` dentro de él.
- **`@Enumerated(EnumType.STRING)`** contra `ORDINAL`, y por qué el orden del enum no debe importar.
- **`Class<E>` y métodos genéricos**: `ApiEnums.fromApi(Palette.class, ...)` sirve para cualquier enum.
- **Migración de datos con `UPDATE ... CASE`**, en el orden agregar, llenar, borrar.
- **Migraciones dentro de una transacción** en PostgreSQL.
- **`Flyway.target`** para probar una migración con datos del formato anterior.
- **Despliegues con dos versiones a la vez**: por qué un cambio de columna en una app con muchos usuarios se hace en dos pasos.
