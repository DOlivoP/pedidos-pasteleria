# Las fotos: almacenamiento S3, permisos y transacciones que tocan dos sistemas

Esta guía explica cómo la API guarda, muestra, copia y borra las fotos del catálogo, de los pedidos y de los clientes. Los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`, sobre todo en `storage/`, `service/PhotoService.java`, `service/PhotoFileListener.java`, `service/CatalogService.java` y `controller/PhotoController.java`. La migración es `V5__create_photos_and_catalog.sql`.

## Qué problema resuelve

Hasta la Fase 11, las fotos vivían en el navegador, en IndexedDB. Si Ana subía la foto de un pastel desde su celular, Luis no la veía en el suyo. Para compartirlas hay que guardarlas en el servidor, y eso trae cuatro preguntas:

- ¿Dónde se guardan los bytes? En un almacenamiento de objetos, fuera de la base.
- ¿Quién puede ver cada foto? El cliente necesita ver las del catálogo sin cuenta; las fotos de los pedidos son privadas.
- ¿Cómo se evita que alguien suba algo que no es una foto?
- ¿Qué pasa si la base y el almacenamiento no están de acuerdo?

## El recorrido completo

1. Ana escoge una foto. La app la reduce en el navegador (unos 300 KB) y la manda a `POST /api/photos` como `multipart/form-data`.
2. `PhotoService` revisa el tamaño y los primeros bytes, sube el archivo a SeaweedFS con una ruta nueva y guarda una fila en `photos` con `attached = false`: todavía nadie la usa.
3. Ana guarda el modelo con `POST /api/catalog` y el `photoId`. `CatalogService` llama a `photos.attach(...)`, que revisa que la foto sea de su pastelería y que nadie más la use, y la marca como usada.
4. Un cliente abre el link. `GET /api/public/shops/muestra` trae el modelo con su `photoId`, y la app pide `GET /api/photos/{id}` sin token. Como el modelo está visible, la API la regresa.
5. El cliente sube su propia foto con `POST /api/public/shops/muestra/photos` y manda la solicitud con su id. La solicitud toma la foto.
6. Ana acepta la solicitud. `OrderService` copia la foto del cliente y la del modelo, y el pedido se queda con las copias.

## Almacenamiento de objetos y S3

Un almacenamiento de objetos guarda archivos en "buckets" (cajones), cada uno identificado por una llave, que es como su ruta: `shops/<id de la pastelería>/<uuid>`. No hay carpetas de verdad ni se edita un archivo a la mitad: se sube completo, se lee completo o se borra.

S3 es el servicio de Amazon que inventó este modelo, y su protocolo se volvió el estándar: casi cualquier proveedor lo habla. Por eso el código usa el SDK de AWS aunque no haya nada de Amazon en el proyecto. En desarrollo, el servidor S3 es SeaweedFS en Docker Compose:

```yaml
storage:
  image: chrislusf/seaweedfs:4.57
  command: mini -dir=/data
  environment:
    AWS_ACCESS_KEY_ID: ${S3_ACCESS_KEY}
    AWS_SECRET_ACCESS_KEY: ${S3_SECRET_KEY}
```

Con esas dos variables, SeaweedFS rechaza cualquier petición que no venga firmada con ellas. La API firma cada petición con las mismas llaves, que viven en el `.env`.

### La interfaz `PhotoStorage`

Los servicios no conocen S3. Dependen de esta interfaz:

```java
public interface PhotoStorage {
    void put(String key, byte[] content, String contentType);
    byte[] get(String key);
    void copy(String fromKey, String toKey);
    void delete(String key);
}
```

`S3PhotoStorage` la implementa con el `S3Client` del SDK. Es la misma idea que `CurrentUserProvider` en la Fase 10: el servicio pide "algo que guarde archivos", y Spring le inyecta la implementación que exista. Si mañana las fotos se van a otro lado, solo cambia esa clase.

### Armar el cliente: `StorageConfig`

`S3PhotoStorage` no lleva `@Component`. La crea un método `@Bean` en `StorageConfig`, porque antes hay que armar el `S3Client` con la configuración:

```java
S3Client.builder()
        .endpointOverride(properties.endpoint())      // http://localhost:8333
        .region(Region.of(properties.region()))
        .credentialsProvider(...)                      // las llaves del .env
        .forcePathStyle(true)
        .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
        .build();
```

- `endpointOverride`: sin esto, el SDK hablaría con los servidores de Amazon.
- `forcePathStyle(true)`: AWS arma las direcciones como `fotos.servidor/llave`; los servicios locales esperan `servidor/fotos/llave`.
- `WHEN_REQUIRED`: desde 2025 el SDK agrega sumas de verificación nuevas a cada subida, y no todos los servicios compatibles las entienden. Así solo las manda cuando la operación las exige.

`@Bean(destroyMethod = "close")` le dice a Spring que cierre el cliente al apagar la API. Al arrancar, `ensureBucket()` crea el bucket si no existe, así no hay que crearlo a mano.

## Subir un archivo: multipart

Los navegadores mandan archivos con `multipart/form-data`: el cuerpo se parte en secciones, una por campo, y una de ellas trae los bytes. En el controlador:

```java
@PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
public PhotoIdResponse upload(@RequestPart("file") MultipartFile file) throws IOException {
    return photos.upload(file.getBytes());
}
```

`@RequestPart("file")` saca la sección llamada `file`. El controlador le pasa al servicio solo los bytes: así `PhotoService` no depende de clases de HTTP y se puede probar con un arreglo cualquiera.

El tamaño se limita en dos lugares. `spring.servlet.multipart.max-file-size=2MB` corta el archivo antes de que llegue al controlador; Spring lanza `MaxUploadSizeExceededException` y `GlobalExceptionHandler` responde 413. `PhotoService` revisa otra vez, porque las pruebas con MockMvc no pasan por ese filtro, y por si alguien sube el límite de Spring sin pensar en el servicio.

## Qué es una foto: los primeros bytes

El navegador manda un `Content-Type` con el archivo, pero lo escribe quien hace la petición. Alguien podría subir un HTML diciendo que es `image/jpeg`. Si la API lo guardara y luego lo regresara, el navegador de quien lo abra podría ejecutarlo como página.

Por eso `ImageTypes` lee los primeros bytes, que cada formato tiene fijos:

| Formato | Empieza con |
|---|---|
| JPEG | `FF D8 FF` |
| PNG | `89 50 4E 47 0D 0A 1A 0A` (`89` y luego "PNG") |
| WebP | "RIFF", cuatro bytes de tamaño, y "WEBP" |

Un detalle de Java: `byte` va de -128 a 127, así que `0xFF` guardado en un byte vale -1. Para comparar, se convierte con `bytes[i] & 0xFF`, que lo deja entre 0 y 255.

El tipo que se guarda en la tabla es el que detectó el servidor, y es el que la API manda al regresar la foto.

## Quién ve cada foto

`GET /api/photos/{id}` está abierto en `SecurityConfig`, porque el cliente del link no tiene token:

```java
.requestMatchers(HttpMethod.GET, "/api/photos/*").permitAll()
```

Abrir la ruta no quiere decir que todo se vea. La regla vive en `PhotoService.read`:

```java
if (!catalog.existsByPhotoIdAndVisibleTrue(id)) {
    CurrentUser me = currentUser.find()
            .orElseThrow(() -> new UnauthorizedException("Entra a tu cuenta para ver esta foto."));
    if (!me.shopId().equals(photo.getShopId())) {
        throw new NotFoundException(NOT_FOUND);
    }
}
```

- Foto de un modelo visible: la ve cualquiera.
- Cualquier otra, sin sesión: 401.
- De otra pastelería: 404 y no 403. Un 403 diría "esta foto existe, pero no es tuya"; un 404 no dice nada.

`currentUser.find()` es nuevo en esta fase: regresa un `Optional` vacío si no hay sesión, en lugar de lanzar la excepción como `get()`. Sirve para rutas abiertas que responden distinto según quién pregunta.

### Del lado de la app

Un `<img src="/api/photos/...">` no puede mandar el header `Authorization`. Por eso `getPhotoUrl` pide la foto con `fetch`, recibe un `Blob` y lo convierte en una dirección local con `URL.createObjectURL`. `usePhotoUrl` libera esa dirección cuando el componente desaparece, para no gastar memoria.

En el link de clientes, `StoredPhoto` lleva `isPublic` y la foto se pide sin token, como el resto de la página pública.

La respuesta lleva `Cache-Control: max-age=86400, private`. Una foto nunca cambia (si cambia, es otra foto con otro id), así que el navegador puede guardarla un día. `private` evita que la guarde un proxy compartido.

## Fotos sin usar

Subir la foto y usarla son dos pasos. Entre uno y otro puede pasar algo: el cliente cierra la página, la solicitud falla, Ana cancela el modelo. La columna `attached` dice si alguien ya la tomó.

`attach` revisa dos cosas antes de marcarla: que sea de la misma pastelería y que nadie la use todavía. Sin esa revisión, un cliente podría mandar en su solicitud el id de la foto de un modelo, o de una foto de otra pastelería, y la solicitud apuntaría a ella.

Cada noche, `PhotoCleanupJob` borra las que siguen sin usar un día después:

```java
@Scheduled(cron = "0 30 3 * * *", zone = "America/Mexico_City")
void deleteUnusedPhotos() { ... }
```

La expresión cron se lee "segundo 0, minuto 30, hora 3, cualquier día, cualquier mes, cualquier día de la semana": todos los días a las 3:30 de la mañana. Para que Spring busque métodos con `@Scheduled`, `PedidosApplication` lleva `@EnableScheduling`.

El índice de la migración solo incluye las fotos sin usar, que son pocas:

```sql
CREATE INDEX photos_unattached_idx ON photos (created_at) WHERE NOT attached;
```

Es un índice parcial: PostgreSQL no gasta espacio indexando las miles de fotos que sí se usan.

## Dos sistemas, una transacción

`@Transactional` protege la base: si algo falla, PostgreSQL deshace todo. Pero SeaweedFS es otro sistema, y la transacción no lo alcanza. Hay dos casos peligrosos:

1. Se sube el archivo, y luego la transacción falla. La fila nunca existió, pero el archivo sí. Nadie puede llegar a él.
2. Se borra el archivo, y luego la transacción falla. La fila regresa, pero apunta a un archivo que ya no existe. La foto sale rota.

El segundo es peor, porque se pierde algo que se veía. La regla que sale de ahí: un archivo se borra solo cuando ya se sabe cómo terminó la transacción.

### `@TransactionalEventListener`

Spring tiene eventos: un servicio publica un objeto y otros componentes lo reciben. `@TransactionalEventListener` agrega una condición: el método solo corre en cierta fase de la transacción.

```java
// En PhotoService, al subir:
storage.put(key, content, contentType);
events.publishEvent(new PhotoFileEvents.Written(key));

// En PhotoService, al descartar:
photos.delete(photo);
events.publishEvent(new PhotoFileEvents.Discarded(photo.getStorageKey()));
```

```java
// En PhotoFileListener:
@TransactionalEventListener(phase = TransactionPhase.AFTER_ROLLBACK)
void onRollback(PhotoFileEvents.Written event) { delete(event.key()); }

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void onCommit(PhotoFileEvents.Discarded event) { delete(event.key()); }
```

Spring guarda el evento y espera. Si la transacción se confirma, corre los `AFTER_COMMIT`; si se deshace, los `AFTER_ROLLBACK`. Un archivo recién subido solo se borra si su fila no llegó a guardarse, y el de una foto descartada solo cuando su fila ya se borró de verdad.

Si el borrado falla después del commit, ya no hay nada que deshacer: el listener lo anota en el log y queda un archivo sin fila. Es basura que ocupa espacio, pero nadie la ve. Esa es la idea general cuando una operación toca dos sistemas: no existe una transacción que cubra a los dos, así que se ordena el trabajo para que un error deje basura inofensiva en lugar de datos rotos.

`PhotoFilesIntegrationTest` prueba los dos casos contra SeaweedFS real. La del rollback usa `TransactionTemplate`, que abre una transacción a mano dentro de la prueba, sube una foto y llama a `status.setRollbackOnly()`. Si se cambia el listener a la fase equivocada, la prueba falla.

## El orden en que Hibernate escribe

Cuando `CatalogService.update` cambia la foto de un modelo, pasan dos cosas en la misma transacción: el modelo apunta a la foto nueva y la foto vieja se borra. La tabla `catalog_models` tiene una llave foránea hacia `photos`. Si Hibernate borrara la foto antes de actualizar el modelo, PostgreSQL rechazaría el `DELETE`.

No pasa porque Hibernate junta los cambios y los manda al final en un orden fijo: primero los `INSERT`, luego los `UPDATE` y al último los `DELETE`. El modelo deja de apuntar a la foto vieja antes de que se borre.

## Las fotos del pedido: `@ElementCollection` otra vez

Las fotos de un pedido son una lista de `OrderPhoto`, un `@Embeddable` con el id de la foto y su tipo, en la tabla `order_photos`. Es lo mismo que los sabores de la lista de precios en la Fase 11, con `@OrderColumn` para guardar el orden.

Guarda `UUID photoId` y no la entidad `Photo`: el pedido nunca necesita la ruta del archivo, y la llave foránea de la tabla ya cuida que la foto exista.

Al quitar la primera de tres fotos, Hibernate no borra esa fila y ya. Recorre las siguientes un lugar hacia arriba con `UPDATE` (la posición 0 recibe la foto que estaba en la 1) y borra la última. A la mitad, la misma foto está en dos filas, y la regla `UNIQUE (photo_id)` fallaría. Por eso es `DEFERRABLE INITIALLY DEFERRED`, igual que en la Fase 11: PostgreSQL la revisa al hacer commit.

Agregar o quitar una foto también sube la `version` del pedido, porque la colección es parte del pedido. Si alguien edita el pedido mientras otra persona le agrega una foto, la edición recibe un 409, como con cualquier otro cambio.

## Copiar al aceptar

Cuando Ana acepta una solicitud, el pedido se queda con copias de la foto del cliente y de la foto del modelo. Con copias, borrar el modelo del catálogo no deja al pedido sin foto.

La copia la hace el almacenamiento (`CopyObject` de S3): los bytes no pasan por la API. Luego se guarda una fila nueva en `photos`. Como en la subida, la copia publica un evento `Written`, y si la transacción falla, el archivo copiado se borra.

Si la foto original ya no existe (el modelo se borró antes de aceptar), `copyAttached` regresa un `Optional` vacío y el pedido se crea sin ella.

## Pruebas

| Prueba | Qué revisa |
|---|---|
| `ImageTypesTest` | Reconoce JPEG, PNG y WebP; rechaza texto y archivos muy cortos |
| `PhotoFilesIntegrationTest` | El rollback borra el archivo, el commit también, y la limpieza solo toca las fotos viejas sin usar |
| `CatalogApiIntegrationTest` | Permisos de las fotos, archivos no válidos o grandes, fotos públicas del catálogo, cambiar y borrar fotos, mover modelos |
| `OrderPhotoApiIntegrationTest` | Agregar y quitar fotos del pedido, y el recorrido completo del cliente hasta el pedido con sus copias |

Las pruebas de integración usan un SeaweedFS de verdad. `TestcontainersConfiguration` lo levanta con `GenericContainer`, porque no tiene `@ServiceConnection` como PostgreSQL. Su dirección se pasa con un `DynamicPropertyRegistrar`: Docker escoge un puerto libre al azar, y ese bean lo lee cuando el contenedor ya arrancó.

También hay un `DatabaseCleaner` nuevo que corre `TRUNCATE shops CASCADE` antes de cada prueba. Con tantas tablas que dependen unas de otras, borrar repositorio por repositorio en el orden correcto se volvió frágil. `CASCADE` vacía la tabla de pastelerías y todas las que dependen de ella.

## Conceptos de Java y Spring que aparecieron

- **`MultipartFile` y `@RequestPart`**: cómo recibe Spring un archivo de un formulario.
- **`@Bean(destroyMethod = "close")`**: un bean que Spring cierra al apagar la aplicación.
- **`@ConfigurationProperties` con `URI`**: Spring convierte el texto de `application.properties` al tipo del record.
- **`Optional`**: `find()` regresa "puede que haya un usuario o puede que no", y obliga a quien lo usa a decidir qué hacer si no hay.
- **Eventos de Spring**: `ApplicationEventPublisher.publishEvent` y `@TransactionalEventListener` con sus fases.
- **`@Scheduled` y `@EnableScheduling`**: tareas que Spring corre solas con una expresión cron.
- **`TransactionTemplate`**: abrir y controlar una transacción a mano, útil en pruebas.
- **Índices parciales de PostgreSQL**: `CREATE INDEX ... WHERE`.
- **Restricciones `DEFERRABLE`**: otra vez, ahora con el orden de las fotos.
- **Genéricos con límite**: el ayudante de las pruebas `<B extends AbstractMockHttpServletRequestBuilder<B>> B as(String token, B request)` sirve igual para peticiones normales y con archivos, y regresa el mismo tipo que recibió.
