# La API que falta construir

Este documento junta los comentarios `// TODO backend` del frontend (quedan 4). Sirve como punto de partida para la etapa de Spring Boot: dice qué endpoints necesita la app, quién puede llamarlos y qué hace hoy el modo muestra en su lugar.

Cada función de `src/services/` corresponde a un endpoint. Cuando la API exista, esas funciones cambian `localStorage` por `fetch` y las pantallas no se tocan.

## Convenciones

- Todo vive bajo `/api`. Lo que usan los clientes sin cuenta vive bajo `/api/public`.
- El JSON usa los DTOs de `src/services/dto.ts`. Las fechas van como texto ISO 8601 (`2026-12-12T15:00:00Z`) y el dinero como número en pesos, con hasta dos decimales. En Java el dinero es `BigDecimal`.
- Los errores regresan un `ProblemDetail` (`{ status, title, detail }`) y `detail` trae el mensaje en español. `src/services/http.ts` convierte el código HTTP en uno de los que ya entiende `ServiceError`:

| `code` | HTTP | Cuándo |
|---|---|---|
| `invalid` | 400 | Falta un dato o no cumple una regla |
| `unauthorized` | 401 | No hay sesión o el token venció |
| `forbidden` | 403 | La persona tiene sesión, pero solo el admin puede hacer eso (productos, marca, equipo) |
| `not-found` | 404 | El pedido, producto, modelo, foto o pastelería no existe |
| `conflict` | 409 | Alguien más cambió el pedido, la solicitud ya se revisó, ya hay un producto con ese nombre o la cuenta ya existe |
| `invalid` | 413 | La foto pesa más de 2 MB |
| `invalid` | 429 | Se pidió otro código demasiado pronto, o se pasó el límite de peticiones por hora |
| `unknown` | 503 | El correo con el código no salió. Se puede intentar otra vez de inmediato |
| `unknown` | 500 | Cualquier otra cosa |

- Con sesión quiere decir que la petición lleva `Authorization: Bearer <JWT>`.

## Endpoints

### Inicio de sesión (`authService.ts`)

| Método y ruta | Sesión | Estado | Qué hace |
|---|---|---|---|
| `POST /api/auth/signup` `{ name, shopName, email }` | No | Hecho (Fase 10) | Manda el código. La cuenta y su pastelería se crean al confirmarlo. 409 si ya existe |
| `POST /api/auth/code` `{ email }` | No | Hecho (Fase 10) | Manda un código para entrar. 404 si no hay cuenta, 429 si pasaron menos de 30 segundos desde el anterior |
| `POST /api/auth/verify` `{ email, code }` | No | Hecho (Fase 10) | Regresa `{ token, user }` |
| `POST /api/auth/login` `{ email, password }` | No | Hecho (Fase 35) | Regresa `{ token, user }`. 401 con el mismo mensaje si el correo no existe, no tiene contraseña o no coincide; 429 tras 20 intentos por hora desde una IP o 10 a un mismo correo. La app la usa desde la Fase 36 |
| `POST /api/auth/password` `{ email, code, password }` | No | Hecho (Fase 35) | Crea o cambia la contraseña con un código de `/api/auth/code` y regresa `{ token, user }`. 400 si tiene menos de 8 caracteres o más de 72 bytes, y el código sigue sirviendo |
| `GET /api/auth/me` | Sí | Hecho (Fase 10) | Regresa el usuario con su rol (desde la Fase 14), `hasPassword` (desde la Fase 35) y su correo (desde la Fase 36), o 401 si el token venció o la persona ya no está en el equipo |

El servidor guarda solo el hash del código, lo vence a los 10 minutos y lo borra al quinto intento fallido. Desde la Fase 15 se entra solo con correo, y el código sale por SMTP: a Mailpit en desarrollo y a la cuenta que diga el `.env` en producción (decisión 21). Si el correo no sale, la API responde 503 y no guarda el código. Con el perfil `dev` la respuesta también trae `demoCode` para que la app lo muestre.

### Pedidos (`ordersService.ts`)

| Método y ruta | Estado | Qué hace |
|---|---|---|
| `GET /api/orders?from=&to=` | Hecho (Fase 9) | Los pedidos de un rango de fechas, de hasta dos años |
| `GET /api/orders/search?q=` | Hecho (Fase 31) | Busca en todos los pedidos por nombre (sin mayúsculas ni acentos) o por parte del teléfono. Del más reciente al más viejo, hasta 50. 400 con menos de dos letras |
| `GET /api/orders/unpaid` | Hecho (Fase 32) | Lo que falta por cobrar: los pedidos pendientes que deben dinero, de cualquier fecha, y la suma de sus saldos (decisión 38) |
| `GET /api/orders/{id}` | Hecho (Fase 9) | Un pedido |
| `POST /api/orders` | Hecho (Fase 9) | Crea un pedido, con anticipo opcional |
| `PUT /api/orders/{id}` | Hecho (Fase 9) | Cambia los datos del pedido. Lleva `version`; si ya no es la del pedido, responde 409 |
| `PATCH /api/orders/{id}/status` `{ status }` | Hecho (Fase 9) | Entregado, cancelado o pendiente |
| `POST /api/orders/{id}/payments` `{ amount }` | Hecho (Fase 9) | Registra un pago. 400 si es más de lo que falta |
| `POST /api/orders/{id}/photos` | Hecho (Fase 12) | Sube una foto (multipart, con `kind`) y regresa el pedido |
| `DELETE /api/orders/{id}/photos/{photoId}` | Hecho (Fase 12) | Quita la foto y borra el archivo |

Todos piden sesión desde la Fase 10, y cada uno ve solo los pedidos de la pastelería del token. Al abrir, la app pide de 90 días atrás a un año adelante; desde la Fase 31 pide aparte los meses del Calendario que quedan fuera, los pedidos sueltos que abren por link y la búsqueda (decisión 37). Desde la Fase 11, `POST /api/orders` recibe `requestId`: crea el pedido y marca la solicitud como aceptada en la misma transacción, y responde 409 si ya se revisó. Desde la Fase 12, el pedido se queda con copias de la foto del cliente y de la foto del modelo.

### Productos

| Método y ruta | Estado | Qué hace |
|---|---|---|
| `GET /api/products` | Hecho (Fase 24) | Los productos con sus grupos y opciones, en orden |
| `POST /api/products` | Hecho (Fase 24) | Solo el admin. Crea un producto al final. 409 si el nombre ya existe |
| `PUT /api/products/{id}` | Hecho (Fase 24) | Solo el admin. Lo cambia completo. Los grupos y opciones que ya existían viajan con su id y lo conservan |
| `DELETE /api/products/{id}` | Hecho (Fase 24) | Solo el admin. Lo borra con sus modelos y fotos. Los pedidos conservan su copia |
| `POST /api/products/{id}/move` `{ direction }` | Hecho (Fase 24) | Solo el admin. Lo sube (-1) o baja (1) y regresa la lista |
| `PUT /api/shop/delivery-fee` `{ deliveryFee }` | Hecho (Fase 24) | Solo el admin. El costo del envío a domicilio |

Cada grupo dice si es obligatorio, si se escogen varias opciones y si define el precio. Solo un grupo por producto puede definir el precio, y tiene que ser obligatorio y de una sola opción. El precio de una pieza es la opción de ese grupo (o el precio base, si no hay) más las opciones de los demás grupos (decisión 30). Los precios van en pesos enteros.

Desde la Fase 24 los pedidos y solicitudes llevan `lines` en lugar de pasteles, cupcakes y extras: cada renglón es `{ productId, quantity, optionIds }`. Al editar un pedido, un renglón que no cambió se manda como `{ keepLineId }` y se queda con sus precios. La lista de precios (`/api/price-list`) ya no existe.

### Equipo (`teamService.ts`)

| Método y ruta | Estado | Qué hace |
|---|---|---|
| `GET /api/team` | Hecho (Fase 14) | El equipo. Los correos solo le llegan al admin |
| `POST /api/team` `{ name, email, role }` | Hecho (Fase 14) | Solo el admin. Agrega a alguien, que entra con el código de siempre. 409 si el correo ya tiene cuenta |
| `PUT /api/team/{id}/role` `{ role }` | Hecho (Fase 14) | Solo el admin. Cambia el rol. 409 si la pastelería se quedaría sin admin |
| `DELETE /api/team/{id}` | Hecho (Fase 14) | Solo el admin. Baja suave: sus pedidos y pagos conservan su nombre. 409 si es ella misma o el último admin |

El rol se lee de la base en cada petición, así que un cambio o una baja cuentan de inmediato (decisión 20).

### Resumen

| Método y ruta | Estado | Qué hace |
|---|---|---|
| `GET /api/stats?period=week&date=2026-12-15` | Hecho (Fase 28) | Solo el admin. Las estadísticas del periodo (`day`, `week`, `month` o `year`) que contiene a `date`. Sin fecha, el de hoy; sin periodo, la semana |

Responde las preguntas de la pestaña Resumen: pedidos y venta, dinero cobrado, los cinco productos con más piezas, los cuatro canales, los cinco clientes que más gastaron y lo que anotó y cobró cada persona del equipo. Desde la Fase 44 trae también `favorites`, `requests` y `customers` (decisión 50):

- `favorites`: la opción más pedida de cada grupo en el producto que aparece en más pedidos. Es `null` si no hubo ventas.
- `requests`: las solicitudes del link que llegaron en el periodo, con cuántas se aceptaron, se rechazaron o siguen sin responder.
- `customers`: cuántos clientes compraron, cuántos por primera vez y cuántos ya tenían un pedido entregado antes del periodo.

La venta y el dinero cobrado traen también el periodo anterior y el cambio en porcentaje (`null` si el anterior fue cero). `series` trae la venta de cada día (semana y mes) o de cada mes (año), con ceros donde no hubo nada, para la gráfica; en el periodo de un día va vacía (decisión 36).

La venta cuenta los pedidos no cancelados por su fecha de entrega. El dinero cobrado cuenta los pagos por la fecha en que se recibieron, también los de pedidos cancelados. La semana va de lunes a domingo, y los cortes se hacen a la medianoche de la zona horaria de la pastelería (decisión 34). La herramienta `sales_summary` del servidor MCP regresa la misma respuesta. En el frontend la usa `statsService.ts`; en modo muestra, `utils/stats.ts` hace las mismas cuentas con los pedidos del navegador (decisión 35).

### Catálogo (`catalogService.ts`)

| Método y ruta | Estado | Qué hace |
|---|---|---|
| `GET /api/catalog` | Hecho (Fase 12) | Todos los modelos, visibles y ocultos |
| `POST /api/catalog` | Hecho (Fase 12) | Crea un modelo al final |
| `PUT /api/catalog/{id}` | Hecho (Fase 12) | Lo cambia. Si cambió la foto, borra la anterior |
| `DELETE /api/catalog/{id}` | Hecho (Fase 12) | Lo borra con su foto |
| `POST /api/catalog/{id}/move` `{ direction }` | Hecho (Fase 12) | Lo sube (-1) o baja (1) un lugar y regresa el catálogo |

Todos piden sesión. La columna `position` guarda el orden; al mover, dos modelos intercambian su número. Desde la Fase 24 cada modelo apunta a un producto (`productId`) y guarda las opciones que lleva (`optionIds`); puede dejar grupos sin escoger para que el cliente los elija. En el link solo salen los modelos de productos visibles.

### Fotos (`photosService.ts`)

| Método y ruta | Sesión | Estado | Qué hace |
|---|---|---|---|
| `POST /api/photos` | Sí | Hecho (Fase 12) | Sube una foto sin usar y regresa su id |
| `GET /api/photos/{id}` | Depende | Hecho (Fase 12) | Regresa la imagen |
| `POST /api/photos/{id}/copy` | Sí | Hecho (Fase 12) | Copia una foto de la pastelería, por ejemplo la de un pedido para el catálogo |
| `DELETE /api/photos/{id}` | Sí | Hecho (Fase 12) | Borra una foto sin usar. 409 si un modelo, pedido o solicitud la usa |

Los archivos van a un almacenamiento compatible con S3 (SeaweedFS en desarrollo) y la tabla `photos` guarda la ruta, el tipo y el tamaño (decisión 18). El servidor reconoce JPEG, PNG y WebP por sus primeros bytes y acepta hasta 2 MB, aunque el navegador ya haya reducido la foto.

Las fotos de modelos y productos visibles las ve cualquiera, porque salen en el link. Las demás solo las ve su pastelería: sin sesión responde 401 y a otra pastelería, 404. La app pide las fotos con `fetch` y no con `<img src>`, porque un `<img>` no puede mandar el token.

### Link para clientes (`requestsService.ts`, `photosService.ts`)

| Método y ruta | Sesión | Estado | Qué hace |
|---|---|---|---|
| `GET /api/public/shops/{slug}` | No | Hecho (Fase 11) | Nombre, paleta, logo, productos visibles, modelos visibles y costo del envío |
| `POST /api/public/shops/{slug}/requests` | No | Hecho (Fase 11) | Crea la solicitud y recalcula el precio. 429 si se pasa del límite |
| `POST /api/public/shops/{slug}/photos` | No | Hecho (Fase 12) | La foto de referencia del cliente. 5 por hora por IP |
| `GET /api/requests` | Sí | Hecho (Fase 11, ETag en Fase 33) | La bandeja, con las nuevas primero. Responde 304 si no cambió (decisión 39) |
| `POST /api/requests/{id}/reject` | Sí | Hecho (Fase 11) | Rechaza la solicitud. 409 si ya se revisó |
| `GET /api/shop` | Sí | Hecho (Fase 11) | La pastelería de quien entró, con su marca y el slug de su link |
| `PUT /api/shop/brand` | Sí | Hecho (Fase 13) | Solo el admin. Cambia nombre, link, color y logo. 400 si el color no pasa AA, 409 si otra pastelería ya usa el link |
| `DELETE /api/shop` | Sí | Hecho (Fase 22) | Solo el admin. Borra la pastelería con sus pedidos, fotos y equipo. No se puede deshacer |

Los endpoints públicos y los de pedir código tienen un límite por hora: 5 solicitudes por IP, 3 por teléfono y 10 códigos por IP. Los contadores viven en memoria (decisión 17). Al publicar la API detrás de un proxy hay que configurar `server.forward-headers-strategy` para que el límite use la IP del cliente. Aceptar no tiene endpoint propio: es `POST /api/orders` con `requestId`.

## Lo que el servidor hace y el modo muestra no

**Varias pastelerías.** En la API ya hay varias: cada tabla lleva `shop_id`, cada consulta filtra por la pastelería del token y el `slug` es único. Desde la Fase 13, cada pastelería guarda su nombre, link, color y logo, y la app los usa en todas las pantallas (decisión 19). `brand.ts` solo tiene los valores con los que arranca una pastelería nueva. El ícono y el nombre de la app instalada se generan al compilar y son iguales para todas; hacerlos por pastelería necesitaría un manifest servido por la API.

**Roles.** Desde la Fase 14 hay dos: admin y equipo. Solo el admin cambia productos, marca y equipo; lo del día a día lo hace todo el equipo (decisión 20). Si algún día cada pastelería necesita roles propios, harían falta tablas de permisos.

**Fotos sin usar.** Una foto recién subida queda sin usar hasta que un modelo, pedido o solicitud la toma. Si el cliente sube su foto y la solicitud falla, o un modelo no se guarda, nadie la toma. `PhotoCleanupJob` (con `@Scheduled`) borra cada noche las que siguen sin usar un día después. Las de una solicitud rechazada se quedan, porque la bandeja todavía la muestra.

**Solicitudes nuevas en vivo.** `RequestsProvider` vuelve a pedir la bandeja cuando la app regresa al frente. Con el servidor se puede preguntar cada minuto o usar Server-Sent Events.

**Mensajes de WhatsApp.** Hoy la persona los manda desde su teléfono con un link `wa.me`. Mandarlos automáticos requiere la API de WhatsApp Business, que cobra por mensaje, así que queda fuera mientras el proyecto sea de gasto cero.

**Link con dominio propio.** El link es `#/p/<slug>` sobre la dirección de la app. Con un dominio quedaría como `pedidos.app/mi-pasteleria` (`SettingsScreen.tsx`).

## Dónde está cada comentario

| Archivo | Comentarios | Tema |
|---|---|---|
| `services/api/ordersApi.ts` | 1 | Historial por rango |
| `screens/SettingsScreen.tsx` | 1 | Dominio propio |
| `store/RequestsProvider.tsx` | 1 | Solicitudes nuevas en vivo |
| `utils/requestMessages.ts` | 1 | WhatsApp automático (con costo) |

Para volver a contarlos:

```bash
grep -rn "TODO backend" src
```
