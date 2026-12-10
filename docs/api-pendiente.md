# La API que falta construir

Este documento junta los comentarios `// TODO backend` del frontend (quedan 18). Sirve como punto de partida para la etapa de Spring Boot: dice qué endpoints necesita la app, quién puede llamarlos y qué hace hoy el modo muestra en su lugar.

Cada función de `src/services/` corresponde a un endpoint. Cuando la API exista, esas funciones cambian `localStorage` por `fetch` y las pantallas no se tocan.

## Convenciones

- Todo vive bajo `/api`. Lo que usan los clientes sin cuenta vive bajo `/api/public`.
- El JSON usa los DTOs de `src/services/dto.ts`. Las fechas van como texto ISO 8601 (`2026-12-12T15:00:00Z`) y el dinero como número en pesos, con hasta dos decimales. En Java el dinero es `BigDecimal`.
- Los errores regresan un `ProblemDetail` (`{ status, title, detail }`) y `detail` trae el mensaje en español. `src/services/http.ts` convierte el código HTTP en uno de los que ya entiende `ServiceError`:

| `code` | HTTP | Cuándo |
|---|---|---|
| `invalid` | 400 | Falta un dato o no cumple una regla |
| `unauthorized` | 401 | No hay sesión o el token venció |
| `not-found` | 404 | El pedido, modelo o pastelería no existe |
| `conflict` | 409 | Alguien más cambió el pedido, la solicitud ya se revisó o la cuenta ya existe |
| `invalid` | 429 | Se pidió otro código demasiado pronto, o se pasó el límite de peticiones por hora |
| `unknown` | 500 | Cualquier otra cosa |

- Con sesión quiere decir que la petición lleva `Authorization: Bearer <JWT>`.

## Endpoints

### Inicio de sesión (`authService.ts`)

| Método y ruta | Sesión | Estado | Qué hace |
|---|---|---|---|
| `POST /api/auth/signup` `{ name, shopName, contact }` | No | Hecho (Fase 10) | Manda el código. La cuenta y su pastelería se crean al confirmarlo. 409 si ya existe |
| `POST /api/auth/code` `{ contact }` | No | Hecho (Fase 10) | Manda un código para entrar. 404 si no hay cuenta, 429 si pasaron menos de 30 segundos desde el anterior |
| `POST /api/auth/verify` `{ contact, code }` | No | Hecho (Fase 10) | Regresa `{ token, user }` |
| `GET /api/auth/me` | Sí | Hecho (Fase 10) | Regresa el usuario, o 401 si el token venció |

El servidor guarda solo el hash del código, lo vence a los 10 minutos y lo borra al quinto intento fallido. Falta mandarlo de verdad: hoy `LogCodeSender` lo escribe en el log, y con el perfil `dev` la respuesta trae `demoCode` para que la app lo muestre. Antes de publicar la app hay que cambiar `LogCodeSender` por uno que mande correos.

### Pedidos (`ordersService.ts`)

| Método y ruta | Estado | Qué hace |
|---|---|---|
| `GET /api/orders?from=&to=` | Hecho (Fase 9) | Los pedidos de un rango de fechas, de hasta dos años |
| `GET /api/orders/{id}` | Hecho (Fase 9) | Un pedido |
| `POST /api/orders` | Hecho (Fase 9) | Crea un pedido, con anticipo opcional |
| `PUT /api/orders/{id}` | Hecho (Fase 9) | Cambia los datos del pedido. Lleva `version`; si ya no es la del pedido, responde 409 |
| `PATCH /api/orders/{id}/status` `{ status }` | Hecho (Fase 9) | Entregado, cancelado o pendiente |
| `POST /api/orders/{id}/payments` `{ amount }` | Hecho (Fase 9) | Registra un pago. 400 si es más de lo que falta |
| `POST /api/orders/{id}/photos` | Fase 12 | Sube una foto (multipart, con `kind`) |
| `DELETE /api/orders/{id}/photos/{photoId}` | Fase 12 | Quita la foto y borra el archivo |

Todos piden sesión desde la Fase 10, y cada uno ve solo los pedidos de la pastelería del token. Desde la Fase 11, `POST /api/orders` recibe `requestId`: crea el pedido y marca la solicitud como aceptada en la misma transacción, y responde 409 si ya se revisó. Copiar las fotos de la solicitud al pedido llega con las fotos, en la Fase 12.

### Lista de precios (`pricesService.ts`)

| Método y ruta | Estado | Qué hace |
|---|---|---|
| `GET /api/price-list` | Hecho (Fase 11) | La lista. Si la pastelería no ha guardado una, la de ejemplo |
| `PUT /api/price-list` | Hecho (Fase 11) | La reemplaza completa, con las mismas reglas y mensajes que la app |

Cuando haya roles, solo la dueña puede usar el `PUT`. La pantalla `PricesScreen` también tiene que esconder el botón de guardar para los demás.

### Catálogo (`catalogService.ts`)

| Método y ruta | Qué hace |
|---|---|
| `GET /api/catalog` | Todos los modelos, visibles y ocultos |
| `POST /api/catalog` | Crea un modelo |
| `PUT /api/catalog/{id}` | Lo cambia. Si cambió la foto, borra la anterior |
| `DELETE /api/catalog/{id}` | Lo borra con su foto |
| `POST /api/catalog/{id}/move` `{ direction }` | Lo sube o baja un lugar |

Todos piden sesión. La tabla necesita una columna `position` para el orden.

### Fotos (`photosService.ts`)

| Método y ruta | Sesión | Qué hace |
|---|---|---|
| `POST /api/photos` | Sí | Sube una foto y regresa su id |
| `GET /api/photos/{id}` | Depende | Regresa la imagen o una URL firmada |
| `DELETE /api/photos/{id}` | Sí | Borra el archivo |

Los archivos van a un almacenamiento de objetos (MinIO en desarrollo, R2 o S3 después) y la tabla guarda la ruta. El servidor revisa el tipo y el tamaño aunque el navegador ya haya reducido la foto.

`GET /api/photos/{id}` necesita una regla: las fotos de modelos visibles son públicas porque las ve el cliente en el link. Las de pedidos y solicitudes piden sesión. Hoy `getPhotoUrl` no revisa nada.

### Link para clientes (`requestsService.ts`, `photosService.ts`)

| Método y ruta | Sesión | Estado | Qué hace |
|---|---|---|---|
| `GET /api/public/shops/{slug}` | No | Hecho (Fase 11) | Nombre y lista de precios. `catalog` llega vacío hasta la Fase 12 |
| `POST /api/public/shops/{slug}/requests` | No | Hecho (Fase 11) | Crea la solicitud y recalcula el precio. 429 si se pasa del límite |
| `POST /api/public/shops/{slug}/photos` | No | Fase 12 | La foto de referencia del cliente |
| `GET /api/requests` | Sí | Hecho (Fase 11) | La bandeja, con las nuevas primero |
| `POST /api/requests/{id}/reject` | Sí | Hecho (Fase 11) | Rechaza la solicitud. 409 si ya se revisó |
| `GET /api/shop` | Sí | Hecho (Fase 11) | La pastelería de quien entró, con el slug de su link |

Los endpoints públicos y los de pedir código tienen un límite por hora: 5 solicitudes por IP, 3 por teléfono y 10 códigos por IP. Los contadores viven en memoria (decisión 17). Al publicar la API detrás de un proxy hay que configurar `server.forward-headers-strategy` para que el límite use la IP del cliente. Aceptar no tiene endpoint propio: es `POST /api/orders` con `requestId`.

## Lo que el servidor hace y el modo muestra no

**Varias pastelerías.** En la API ya hay varias: cada tabla lleva `shop_id`, cada consulta filtra por la pastelería del token y el `slug` es único. El link de Ajustes y el nombre del formulario público ya salen de la API; el resto de la app todavía usa `brand.ts`. El logo, el color y el nombre se guardan por pastelería; al elegir el color hay que validar el contraste AA (`brand.ts`).

**Roles.** Por ahora todos los usuarios pueden todo. La primera regla es que solo la dueña cambia precios.

**Fotos huérfanas.** Quedan fotos sin dueño en tres casos: el cliente sube su foto y la solicitud falla, se rechaza una solicitud con foto, o se sube una foto a un pedido que ya no existe. Un proceso con `@Scheduled` puede borrar cada noche las que nadie usa desde hace un día.

**Solicitudes nuevas en vivo.** `RequestsProvider` vuelve a pedir la bandeja cuando la app regresa al frente. Con el servidor se puede preguntar cada minuto o usar Server-Sent Events.

**Mensajes de WhatsApp.** Hoy la persona los manda desde su teléfono con un link `wa.me`. Mandarlos automáticos requiere la API de WhatsApp Business, que cobra por mensaje, así que queda fuera mientras el proyecto sea de gasto cero.

**Link con dominio propio.** El link es `#/p/<slug>` sobre la dirección de la app. Con un dominio quedaría como `pedidos.app/mi-pasteleria` (`SettingsScreen.tsx`).

## Dónde está cada comentario

| Archivo | Comentarios | Tema |
|---|---|---|
| `config/brand.ts` | 3 | Logo, contraste del color, slug único |
| `services/ordersService.ts` | 2 | Fotos del pedido |
| `services/api/ordersApi.ts` | 2 | Fotos del pedido en el navegador, historial por rango |
| `services/photosService.ts` | 2 | Endpoints de fotos, límite por IP |
| `screens/PublicOrderScreen.tsx` | 2 | Foto de referencia con la API, foto huérfana si falla la solicitud |
| `services/pricesService.ts` | 1 | Solo la dueña guarda |
| `screens/LoginScreen.tsx` | 1 | Mandar el código por correo |
| `services/catalogService.ts` | 1 | Endpoints del catálogo |
| `screens/PricesScreen.tsx` | 1 | Solo la dueña guarda |
| `screens/SettingsScreen.tsx` | 1 | Dominio propio |
| `store/RequestsProvider.tsx` | 1 | Solicitudes nuevas en vivo |
| `utils/requestMessages.ts` | 1 | WhatsApp automático (con costo) |

Para volver a contarlos:

```bash
grep -rn "TODO backend" src
```
