# Solicitudes que llegan solas: sondeo cada minuto y ETag

Esta guía explica cómo la app se entera de una solicitud nueva sin recargar. Los archivos:

- Backend, en `backend/src/main/java/com/pedidosautomaticos/api/`: `config/HttpCacheConfig.java` (el filtro) y `controller/RequestController.java` (el `Cache-Control` de la bandeja).
- Frontend, en `frontend/src/`: `store/RequestsProvider.tsx` (el intervalo) y `utils/requestArrivals.ts` (el texto del aviso).

## Qué problema resuelve

Un cliente manda su pedido por el link. Antes, la pastelería solo lo veía al recargar la app o al volver a ella desde otra. Si la tenía abierta en el mostrador, la solicitud podía esperar horas.

Ahora la app vuelve a pedir la bandeja cada minuto mientras está a la vista. A eso se le llama sondeo (en inglés, polling): el cliente pregunta seguido si hay algo nuevo, en lugar de que el servidor le avise.

## El intervalo en React

```tsx
const timer = setInterval(() => {
  if (document.visibilityState === 'visible') refresh()
}, REQUESTS_POLL_MS)
return () => clearInterval(timer)
```

`refresh` suma uno a un contador (`attempt`), y el efecto que carga la bandeja depende de ese contador, así que vuelve a correr. La función que regresa el efecto limpia el intervalo cuando el almacén se desmonta, por ejemplo al cerrar sesión. Sin ese `clearInterval`, el intervalo seguiría corriendo para siempre.

`document.visibilityState` es `'hidden'` cuando la pestaña está en segundo plano o el celular tiene la pantalla apagada. En ese caso no se pregunta: no gasta datos y deja dormir al servidor de Render.

### Cómo sabe cuáles son nuevas

`knownIds` guarda en una `useRef` los ids de la última carga. Al llegar la lista siguiente, `arrivalMessage` busca las solicitudes con estado `new` cuyo id no estaba:

```ts
const arrived = list.filter((r) => r.status === 'new' && !previousIds.has(r.id))
```

En la primera carga `knownIds` es `undefined` y no hay aviso. Si no fuera así, al abrir la app saldría "Llegaron 3 solicitudes nuevas" con solicitudes que ya estaban.

Va en una `useRef` y no en `useState` porque cambiarla no tiene que redibujar nada, y la carga siguiente necesita leer el valor actual aunque React todavía no haya vuelto a pintar.

`showSuccess` también se guarda en una ref (`notify`). Esa función se crea de nuevo cada vez que cambian los pedidos. Si estuviera en la lista de dependencias del efecto de carga, cada pedido guardado volvería a pedir la bandeja.

## El ETag

Preguntar cada minuto significa mandar la lista completa cada minuto, aunque casi siempre sea la misma. HTTP ya tiene una forma de evitarlo:

1. La primera vez, el servidor responde la lista y un encabezado `ETag: "0a1b2c..."`, una huella del contenido.
2. La siguiente vez, el navegador manda `If-None-Match: "0a1b2c..."`.
3. Si la lista no cambió, el servidor responde `304 Not Modified` sin cuerpo, y el navegador usa la que ya tenía.

En Spring, el filtro `ShallowEtagHeaderFilter` hace los tres pasos:

```java
FilterRegistrationBean<ShallowEtagHeaderFilter> registration = new FilterRegistrationBean<>(new ShallowEtagHeaderFilter());
registration.addUrlPatterns("/api/requests");
```

Un filtro corre antes y después del controlador, para cada petición de las rutas registradas. Este guarda la respuesta en memoria en lugar de mandarla, saca un hash MD5 del cuerpo y lo compara con el `If-None-Match`. Si coinciden, tira el cuerpo y responde 304. Se llama "shallow" (superficial) porque el controlador y la consulta a la base sí corren; solo se ahorra mandar la respuesta.

`FilterRegistrationBean` sirve para registrar un filtro solo en algunas rutas. Si el filtro fuera un `@Bean` suelto, Spring Boot lo pondría en todas.

### El detalle de Spring Security

Spring Security agrega a todas las respuestas `Cache-Control: no-cache, no-store, max-age=0, must-revalidate`, para que el navegador no guarde datos privados. `no-store` significa "no guardes esta respuesta". Sin respuesta guardada, el navegador no tiene un ETag que mandar y el filtro no sirve.

Por eso la bandeja pone su propio encabezado:

```java
return ResponseEntity.ok()
        .cacheControl(CacheControl.noCache().cachePrivate())
        .body(requests.inbox());
```

- `no-cache`: el navegador puede guardar la respuesta, pero antes de usarla tiene que confirmarla con el servidor. Esa confirmación es el `If-None-Match`.
- `private`: solo el navegador del usuario la guarda. Un proxy o una CDN en medio no, porque la lista es de una pastelería en particular.

Spring Security solo escribe su encabezado si la respuesta no trae uno. La prueba `laBandejaRespondeSinCuerpoSiNoCambio` revisa que el encabezado sea `no-cache, private`.

Como el navegador manda el `If-None-Match` solo y convierte el 304 en la lista guardada, `fetch` en `http.ts` recibe un 200 normal. El frontend no cambió para esto.

## Conceptos que aparecieron

- **Polling contra SSE.** Con sondeo el cliente pregunta; con SSE (Server-Sent Events) el servidor mantiene una conexión abierta y avisa al momento. SSE es más inmediato, pero en Render gratis no deja dormir al servidor y hay que reconectar cuando se corta. Para pocas solicitudes al día, un minuto de retraso no importa.
- **Códigos 304 y caché HTTP.** `ETag` con `If-None-Match` compara huellas; `Last-Modified` con `If-Modified-Since` compara fechas. Los dos permiten responder 304.
- **Filtros de servlet.** Corren alrededor del controlador. Spring Security también es una cadena de filtros, y corre antes que este.
- **`useRef` para valores que no se dibujan.** Guarda algo entre renders sin provocar uno nuevo.
