# La marca de cada pastelería: nombre, link, color y logo

> Desde la decisión 29, la pastelería escoge una paleta en lugar de un color. `BrandColors`, la columna `primary_color` y la revisión de contraste en la API ya no existen. Lo que esta guía dice del nombre, el link, el logo y `BrandProvider` sigue igual; para las paletas, lee `paletas.md`.

Esta guía explica cómo cada pastelería cambia su marca y cómo la app la usa en todas sus pantallas. Del lado de la API, los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`, sobre todo en `service/ShopService.java`, `model/BrandColors.java` y `model/Shop.java`; la migración es `V6__add_shop_brand.sql`. Del lado de la app, en `frontend/src/`: `store/BrandProvider.tsx`, `screens/BrandScreen.tsx` y `utils/brandRules.ts`.

## Qué problema resuelve

Hasta la Fase 12, la marca salía de un archivo fijo, `brand.ts`: todas las pastelerías se llamaban "Mi Pastelería" y tenían el mismo verde. Para que cada una tenga la suya hay que responder cuatro preguntas:

- ¿Dónde se guarda? En la tabla `shops`, junto al nombre y el slug que ya estaban.
- ¿Cómo se evita un color con el que no se leen los botones? Con la fórmula de contraste de WCAG, en la API y en la app.
- ¿Qué pasa con el link si la pastelería cambia su slug? Deja de funcionar, y la app lo avisa antes de guardar.
- ¿Cómo llega la marca a todas las pantallas sin pedirla en cada una? Con un contexto de React y una variable CSS.

## El recorrido completo

1. Ana abre Ajustes > Personalizar. La app pide `GET /api/shop` y llena el formulario.
2. Escoge un color, sube un logo y cambia el link. La vista previa de arriba muestra cómo quedará, sin tocar el resto de la app.
3. Presiona Guardar. La app sube el logo con `POST /api/photos` y manda `PUT /api/shop/brand` con el id del logo.
4. `ShopService.updateBrand` revisa el link, el color y el logo, y guarda.
5. La app recibe la marca guardada y se la pasa a `BrandProvider`. Toda la app cambia de color y de nombre en ese momento.
6. Un cliente abre el link nuevo. `GET /api/public/shops/{slug}` ya trae el color y el logo, y el formulario se pinta con ellos.

## La migración: agregar columnas a una tabla con datos

```sql
ALTER TABLE shops
    ADD COLUMN logo_photo_id UUID UNIQUE REFERENCES photos (id),
    ADD COLUMN primary_color VARCHAR(7) NOT NULL DEFAULT '#0f766e'
        CONSTRAINT shops_primary_color_format CHECK (primary_color ~ '^#[0-9a-f]{6}$'),
    ADD CONSTRAINT shops_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
```

La tabla `shops` ya tenía filas cuando corrió esta migración. Una columna nueva `NOT NULL` necesita un valor para esas filas, y eso hace `DEFAULT`: todas las pastelerías que ya existían quedan con el verde de siempre. `logo_photo_id` sí puede ser `NULL`, porque una pastelería puede no tener logo.

`~` es el operador de expresiones regulares de PostgreSQL. Las dos restricciones `CHECK` hacen que la base rechace un color o un slug mal escritos aunque una validación de Java falle. La restricción del slug no rompió los datos de desarrollo porque todos los slugs existentes salieron de `Slugs.from`, que ya produce ese formato. Si alguno no hubiera cumplido, Flyway habría fallado al arrancar y la migración no se habría aplicado.

### `ddl-auto=validate` atrapó un error

La primera versión decía `CHAR(7)`. Al arrancar las pruebas, Hibernate se negó a iniciar:

```
Schema validation: wrong column type encountered in column [primary_color] in table [shops];
found [bpchar (Types#CHAR)], but expecting [varchar(7) (Types#VARCHAR)]
```

Hibernate compara cada entidad con las tablas reales y se detiene si no coinciden. La entidad usa `String`, que Hibernate espera como `VARCHAR`. Este es el beneficio de que Flyway cree las tablas y Hibernate solo las revise: el error salió en las pruebas y no en producción.

## La entidad: un método en lugar de cuatro setters

```java
public void rebrand(String name, String slug, String primaryColor, UUID logoPhotoId) {
    this.name = name;
    this.slug = slug;
    this.primaryColor = primaryColor;
    this.logoPhotoId = logoPhotoId;
}
```

`Shop` no tiene `setName`, `setSlug` y los demás. Tiene un método con nombre de negocio: "cambiar la marca". Así quien lee el código ve qué operaciones existen y no puede cambiar el slug sin pasar por el servicio que lo valida. Es la misma idea que `Order.addPayment` en fases anteriores.

## El contraste: una fórmula de WCAG en Java

Las Pautas de Accesibilidad para el Contenido Web (WCAG) definen cuánto contraste necesita un texto para leerse. Para texto normal, el nivel AA pide una razón de 4.5 a 1 o más. La cuenta está en `BrandColors`:

1. Cada canal (rojo, verde, azul) va de 0 a 255. Se divide entre 255 y se pasa a "lineal" con la fórmula de sRGB. Las pantallas guardan los colores con una curva para aprovechar mejor los bits, y para sumar luz primero hay que deshacerla.
2. La luminancia es la suma de los tres canales, cada uno con su peso: `0.2126 * R + 0.7152 * G + 0.0722 * B`. El verde pesa casi diez veces más que el azul porque el ojo lo ve mucho más claro.
3. La razón de contraste es `(L1 + 0.05) / (L2 + 0.05)`, donde L1 es la luminancia del color más claro. Contra el blanco, L1 es 1.

```java
public static double contrastWithWhite(String color) {
    return (1 + 0.05) / (luminance(color) + 0.05);
}
```

El resultado va de 1 (blanco sobre blanco) a 21 (blanco sobre negro). Las pruebas usan un caso conocido: `#767676` es el gris más claro que pasa AA con texto blanco (4.54), y `#777777` ya no pasa.

Dos detalles de Java:

- `Integer.parseInt(color.substring(1), 16)` lee "0f766e" como un número en base 16. Luego `(rgb >> 16) & 0xFF` saca el rojo: `>>` recorre los bits 16 lugares a la derecha y `& 0xFF` se queda con los últimos 8.
- `BrandColors` es una clase `final` con constructor privado y solo métodos `static`: nadie puede crear objetos de ella ni heredarla. Es el patrón para "una bolsa de funciones" en Java, igual que `Slugs`.

`BrandColors` vive en el paquete `model` y no en `service`, porque `Shop` usa su color por defecto. Si estuviera en `service`, una entidad dependería de la capa de servicios, y las dependencias deben ir hacia abajo: el servicio usa el modelo, no al revés.

## `ShopService.updateBrand`: el orden de las revisiones

```java
if (!Slugs.isValid(slug)) throw new InvalidRequestException(...);            // 400
String color = BrandColors.normalize(input.primaryColor());
if (color == null) throw new InvalidRequestException("El color no es válido."); // 400
if (!BrandColors.readableWithWhite(color)) throw new InvalidRequestException(...); // 400
if (!slug.equals(shop.getSlug()) && shops.existsBySlug(slug)) throw new ConflictException(SLUG_TAKEN); // 409
```

Primero van las revisiones que no tocan la base y al final la que sí. `!slug.equals(shop.getSlug())` evita que la pastelería choque consigo misma: si guarda sin cambiar el link, su propio slug ya existe.

### Dos personas, el mismo slug

`existsBySlug` revisa y luego se guarda. Entre esos dos pasos, otra pastelería podría tomar el mismo slug. La restricción `UNIQUE` de la base lo impide de todos modos, y el servicio convierte ese error en el mismo 409:

```java
try {
    return toResponse(shops.saveAndFlush(shop));
} catch (DataIntegrityViolationException e) {
    throw new ConflictException(SLUG_TAKEN);
}
```

`saveAndFlush` importa aquí. Con `save`, Hibernate guarda el cambio en memoria y lo manda a PostgreSQL al hacer commit, después de que el método ya terminó y fuera del `try`. El error llegaría como un 500. `flush` manda el `UPDATE` en ese momento, así que si la base lo rechaza, el error sale dentro del `try`.

### El logo reusa las fotos

```java
if (!Objects.equals(previousLogo, newLogo)) {
    if (newLogo != null) photos.attach(newLogo, shop.getId());
    if (previousLogo != null) photos.discard(previousLogo);
}
```

Es el mismo patrón que la foto de un modelo en `CatalogService.update`. `attach` revisa que la foto sea de la misma pastelería y que nadie la use. `discard` borra la fila y publica el evento que borra el archivo después del commit (Fase 12). `Objects.equals` sirve porque cualquiera de los dos puede ser `null`, y `previousLogo.equals(...)` lanzaría `NullPointerException`.

Para que el logo se vea en la pantalla de entrada y en el link, la regla de `PhotoService.read` agrega un caso:

```java
private boolean isPublic(UUID id) {
    return catalog.existsByPhotoIdAndVisibleTrue(id) || shops.existsByLogoPhotoId(id);
}
```

`existsByLogoPhotoId` es una consulta derivada: Spring Data lee el nombre del método y arma `SELECT ... WHERE logo_photo_id = ?`.

## La app: una marca para todas las pantallas

### `BrandProvider` y el contexto

`BrandProvider` envuelve toda la app, incluida la pantalla de entrada. Guarda la marca en un estado y la comparte con un contexto de React, igual que la sesión o los pedidos. Cada pantalla que la necesita llama a `useBrand()`.

```tsx
const [brand, setBrand] = useState<CurrentBrand>(readCachedBrand)

useEffect(() => {
  applyBrand(brand)
  document.title = `${brand.name} · Pedidos`
  cacheBrand(brand)
}, [brand])
```

`useState(readCachedBrand)` recibe la función sin llamarla: React la ejecuta una sola vez, al montar. Cada vez que la marca cambia, el efecto pinta el color, cambia el título de la pestaña y guarda una copia en `localStorage`. Al entrar a la cuenta, `Shell` llama a `refresh()`, que pide `GET /api/shop`.

La copia en el dispositivo existe por la pantalla de entrada: aparece antes de saber quién va a entrar, y sin la copia mostraría "Mi Pastelería" aunque la pastelería ya tenga logo. `main.tsx` también la aplica antes de dibujar, para que la pantalla de carga no salga un instante con el verde por defecto.

### Un solo color, toda la app

La app no tiene que repintar cada botón. En `index.css`, todos los tonos del color principal salen de una variable:

```css
--color-primary: var(--brand-primary);
--color-primary-hover: color-mix(in oklab, var(--brand-primary) 82%, black);
--color-primary-soft: color-mix(in oklab, var(--brand-primary) 10%, white);
```

`applyBrand` cambia `--brand-primary` en el elemento raíz de la página, y el navegador recalcula los demás. Las clases de Tailwind como `bg-primary` leen esas variables.

La vista previa de Personalizar usa el mismo truco en pequeño: pone `--color-primary` en el `style` de su propia caja, así los botones de adentro salen del color nuevo y el resto de la app se queda igual hasta guardar.

### El link público

`PublicOrderScreen` pinta la página con el color de la pastelería del link y, al salir, regresa el de la app. Eso importa si alguien del equipo abre su propio link desde su celular: sin regresar el color, la app se quedaría con el de otra pastelería. `LogoBadge` recibe la marca del link en `brand={shop}` en lugar de leer la del contexto.

### El logo en PNG

`compressImage` reduce las fotos en un `<canvas>` y las guarda en JPEG. Para el logo recibe `type: 'image/png'` y un tamaño máximo de 512 px. JPEG no guarda transparencia: un logo redondo con fondo transparente saldría sobre un cuadro negro.

## Pruebas

| Prueba | Qué revisa |
|---|---|
| `BrandColorsTest` | Los extremos (1 y 21), la orilla AA con `#767676` y `#777777`, y que el formato se normalice |
| `SlugsTest` | El formato de un slug escrito a mano |
| `ShopBrandApiIntegrationTest` | Guardar la marca y verla en el link, el 400 del color claro, el 400 y el 409 del slug, cambiar y quitar el logo, y que no se pueda usar la foto de otra pastelería |
| `brandRules.test.ts` | La misma cuenta de contraste en la app, y que los ocho colores de la paleta pasen AA |
| `shopService.test.ts` | El modo muestra (validaciones, logo anterior borrado, link nuevo) y el `PUT` con la API |

La prueba de la paleta evita un error fácil: si alguien agrega un color bonito pero claro, la prueba falla antes de que llegue a la app.

## Conceptos de Java y Spring que aparecieron

- **`ALTER TABLE` con `DEFAULT`**: agregar una columna obligatoria a una tabla que ya tiene filas.
- **Restricciones `CHECK` con expresiones regulares** (`~` en PostgreSQL).
- **`ddl-auto=validate`**: Hibernate revisa al arrancar que las entidades coincidan con las tablas.
- **Métodos de negocio en la entidad** (`rebrand`) en lugar de setters sueltos.
- **Clases de utilidad**: `final`, constructor privado y métodos `static`.
- **Operaciones de bits**: `>>` y `& 0xFF` para separar los canales de un color.
- **`saveAndFlush` y `DataIntegrityViolationException`**: cuándo llega el error de la base y cómo atraparlo.
- **`Objects.equals`**: comparar dos valores que pueden ser `null`.
- **Dependencias entre capas**: el modelo no depende de los servicios.
