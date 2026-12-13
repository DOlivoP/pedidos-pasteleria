# Borrar la pastelería: un borrado real en varias tablas

Esta guía explica cómo la API borra una pastelería con todo lo suyo. Del lado de la API, los archivos están en `backend/src/main/java/com/pedidosautomaticos/api/`: `service/ShopDeletionService.java`, `controller/ShopController.java` y, para los archivos, `service/PhotoFileListener.java`. La prueba es `controller/ShopDeletionApiIntegrationTest.java`. Del lado de la app, en `frontend/src/`: `services/shopService.ts` (`deleteMyShop`) y `screens/SettingsScreen.tsx` (`DeleteShopCard`).

## Qué problema resuelve

Quien crea una cuenta para probar la app no tenía forma de borrarla. Borrar una pastelería toca casi todas las tablas, y las filas se apuntan entre sí con llaves foráneas: un pago apunta a su pedido y a la persona que lo cobró, una solicitud apunta a su foto y al pedido que salió de ella, la pastelería apunta a su logo. Además, las fotos viven en dos lugares: la fila en PostgreSQL y el archivo en el almacenamiento S3.

Hay que resolver tres cosas:

- ¿En qué orden se borra, para que ninguna llave foránea lo impida?
- ¿Cómo se asegura que se borre todo o nada?
- ¿Cómo se borran los archivos, que no están en la base?

## El recorrido completo

1. Ana, admin, toca "Borrar pastelería" al final de Ajustes. El navegador le pregunta si está segura.
2. Acepta. La app manda `DELETE /api/shop` con su JWT.
3. Spring Security revisa el token y `UserAuthenticationConverter` busca a Ana en la base: es `OWNER`.
4. `@PreAuthorize(Roles.OWNER_ONLY)` deja pasar la petición. A Luis, que es del equipo, le respondería 403.
5. `ShopDeletionService.deleteMine()` abre una transacción, lee las rutas de los archivos de las fotos y borra las filas tabla por tabla.
6. Por cada foto publica un aviso `PhotoFileEvents.Discarded`. Spring lo guarda hasta saber cómo termina la transacción.
7. La transacción se confirma. Ahora sí, `PhotoFileListener` borra cada archivo del almacenamiento.
8. La API responde 204 (No Content): salió bien y no hay nada que regresar.
9. La app llama a `expire(...)` del `SessionProvider`, que olvida el token y muestra la entrada con el aviso.

Si después alguien usara el token viejo de Ana, la firma seguiría siendo válida, pero el convertidor ya no la encuentra en la base y la API responde 401.

## El orden de los `DELETE`

Una llave foránea impide borrar una fila mientras otra la apunte. Por ejemplo, `payments.received_by` apunta a `users`: si intentas borrar a Ana antes que sus pagos, PostgreSQL responde con un error de llave foránea y no borra nada.

La regla es borrar primero lo que apunta y después lo apuntado:

```java
jdbc.update("UPDATE shops SET logo_photo_id = NULL WHERE id = ?", shopId);
jdbc.update("DELETE FROM order_requests WHERE shop_id = ?", shopId);
jdbc.update("DELETE FROM catalog_models WHERE shop_id = ?", shopId);
jdbc.update("DELETE FROM orders WHERE shop_id = ?", shopId);
jdbc.update("DELETE FROM photos WHERE shop_id = ?", shopId);
// ...
jdbc.update("DELETE FROM users WHERE shop_id = ?", shopId);
jdbc.update("DELETE FROM shops WHERE id = ?", shopId);
```

La pastelería y su logo se apuntan en las dos direcciones: la foto lleva `shop_id` y la pastelería lleva `logo_photo_id`. Por eso primero se pone el logo en `NULL`, y así la foto se puede borrar antes que la pastelería.

### `ON DELETE CASCADE`

Algunas llaves foráneas se crearon con `ON DELETE CASCADE`, por ejemplo:

```sql
order_id UUID NOT NULL REFERENCES orders (id) ON DELETE CASCADE
```

Eso le dice a PostgreSQL: "si se borra el pedido, borra también esta fila". Por eso no hay un `DELETE` para `order_items`, `cake_tiers`, `order_extras`, `payments` ni `order_photos`: se van solos con `DELETE FROM orders`. Lo mismo pasa con `price_options` al borrar `price_lists`, y con `connection_keys` al borrar `users`.

Las llaves hacia `shops` no tienen cascada a propósito. Si la tuvieran, un `DELETE FROM shops` mal puesto en cualquier parte del código se llevaría todos los pedidos. Así, borrar una pastelería solo pasa en un lugar, donde el orden está escrito.

## `JdbcTemplate` en lugar de JPA

Con JPA, borrar un pedido es `orderRepository.delete(order)`. Para eso Hibernate primero carga el pedido, sus productos y sus fotos en memoria, y luego manda un `DELETE` por cada fila. Con cientos de pedidos serían miles de sentencias.

`JdbcTemplate` es la herramienta de Spring para mandar SQL directo. Es la misma que usa `HealthService` para revisar la conexión. `jdbc.update(sql, valores...)` corre la sentencia y regresa cuántas filas cambió; `jdbc.queryForList(sql, String.class, valores...)` regresa una columna como lista. Los `?` son parámetros: PostgreSQL recibe el valor aparte del SQL, así que no hay inyección de SQL.

Spring crea el `JdbcTemplate` y lo inyecta por el constructor, igual que cualquier otro bean.

¿Se pueden mezclar JPA y SQL directo en la misma transacción? Sí: los dos usan la misma conexión a la base que abrió `@Transactional`. Lo que hay que cuidar es que Hibernate no tenga en memoria entidades que el SQL ya borró. Aquí no pasa, porque `ShopDeletionService` no carga ninguna entidad.

## Todo o nada: `@Transactional`

`deleteMine()` lleva `@Transactional`. Spring abre una transacción antes de llamar al método y la confirma (commit) al terminar. Si cualquier sentencia lanza una excepción, Spring deshace todo (rollback) y la pastelería queda como estaba. Nunca queda una pastelería a medio borrar, sin pedidos pero con su equipo.

## Los archivos: después del commit

PostgreSQL no puede deshacer un archivo que ya se borró de S3. Si los archivos se borraran dentro de la transacción y luego algo fallara, la base regresaría las filas de las fotos, pero sus archivos ya no existirían.

Por eso el servicio solo avisa:

```java
fileKeys.forEach(key -> events.publishEvent(new PhotoFileEvents.Discarded(key)));
```

Y `PhotoFileListener` escucha con `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)`: Spring guarda el aviso y llama al método solo si la transacción se confirmó. Si se deshizo, el aviso se tira y los archivos siguen ahí.

Las rutas de los archivos se leen al principio, antes de borrar las filas de `photos`. Después ya no habría de dónde sacarlas.

## La prueba

`ShopDeletionApiIntegrationTest` corre contra PostgreSQL y SeaweedFS en Docker (Testcontainers):

1. Llena la pastelería de Ana usando la API: precios, un modelo con foto, logo, una solicitud aceptada como pedido con pastel y extras, un pago, una foto del pedido, una llave de conexión y un código pendiente para Luis. Bruno, de otra pastelería, sube una foto.
2. Revisa que cada tabla de la lista `TABLES` tenga al menos una fila. Sin esto, la prueba podría pasar aunque no se borrara nada, porque una tabla vacía ya tiene cero filas.
3. Ana borra su pastelería.
4. Revisa que solo quede lo de Bruno en la base, que los archivos de Ana ya no existan y que el de Bruno siga.
5. Revisa que el token de Ana reciba 401, que su link para clientes responda 404 y que su correo pueda crear una cuenta nueva.

La segunda prueba revisa que Luis reciba 403 y que, sin sesión, la API responda 401.

## En la app

`deleteMyShop()` en `shopService.ts` sigue la regla de siempre: con la API manda `DELETE /shop`; en modo muestra hace lo mismo en el navegador. Como el modo muestra tiene una sola pastelería, borra todas las llaves de localStorage que empiezan con `pedidos.` (`removeAll` en `mock/network.ts`) y vacía las fotos de IndexedDB (`clearBlobs` en `mock/photoStore.ts`).

`DeleteShopCard` en Ajustes solo aparece si `user.role === 'owner'`. Eso es solo para no mostrarle a Luis un botón que no puede usar: quien decide es la API con su 403. Mientras borra, el botón dice "Borrando…" y queda desactivado para que no se mande dos veces. Si falla, muestra el error y el botón vuelve.

## Conceptos de Java y Spring que aparecieron

- **`JdbcTemplate`**: manda SQL directo por la conexión que maneja Spring. `update` para cambios, `queryForList` y `queryForObject` para leer. Los `?` evitan la inyección de SQL.
- **Llaves foráneas y `ON DELETE CASCADE`**: la base impide dejar filas que apunten a otra que ya no existe. Con cascada, borrar la fila apuntada se lleva a las que la apuntan.
- **`@Transactional`**: todo el método es una sola transacción. Si algo falla, se deshace todo.
- **`ApplicationEventPublisher` y `@TransactionalEventListener`**: un servicio publica un aviso y otro lo atiende en una fase de la transacción. Sirve para coordinar la base con sistemas que no saben de transacciones, como S3.
- **`@PreAuthorize`**: la regla de quién puede llamar al endpoint, junto al endpoint.
- **`@ResponseStatus(HttpStatus.NO_CONTENT)`**: el 204 dice que salió bien y que no hay cuerpo en la respuesta.
