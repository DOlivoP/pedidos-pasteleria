# Registro de decisiones

Cada entrada explica qué se decidió, por qué, qué otras opciones había y qué preguntaría un entrevistador.

---

## 1. Historial de git limpio, sin datos de la pastelería original

**Fecha:** 2026-12-08 · **Fase:** 0 → 1

**Decisión:** el repositorio empieza con un solo commit, "Punto de partida del proyecto", hecho en una rama huérfana (`git checkout --orphan`) que reemplazó a `main`. Antes de ese commit se quitaron los datos de la pastelería de la que nació el proyecto:

- `.firebaserc`, que apuntaba a su proyecto de Firebase (con él, `npm run publicar` habría desplegado sobre su hosting).
- `firestore.rules`, que tenía los correos de sus cuentas.
- Las cuentas, la contraseña de muestra y las colonias reales de `src/config.ts` y `src/data/sampleOrders.ts`, cambiadas por datos inventados.

La marca (nombre, logo, colores) se queda por ahora: se reemplaza en la Fase 2 con `src/config/brand.ts`.

**Por qué:** es un proyecto nuevo y separado, y es parte de un portafolio público. El historial heredado tenía datos de otra persona y el identificador de un proyecto de Firebase con datos reales. Borrar los archivos en un commit nuevo no basta: el historial los sigue mostrando.

**Otras opciones:**
- *Conservar el historial heredado.* Es más honesto sobre el origen, pero expone los datos de la pastelería original.
- *Commit inicial con el código tal cual.* Más simple, pero los correos y el ID del proyecto quedarían en el primer commit.
- *Reescribir el historial con `git filter-repo`.* Conserva la evolución, pero es más complejo y no aporta nada a este proyecto nuevo.

**Pregunta de entrevista:** *"¿Por qué no basta con borrar un archivo sensible en un commit nuevo?"*
Porque git guarda cada versión: cualquiera puede ver el archivo con `git log` o `git show` en un commit anterior. Hay que reescribir el historial (rama huérfana, `filter-repo`) y hacer `push --force`. Si era un secreto de verdad (una llave o contraseña), además hay que **rotarlo**, porque pudo haberse copiado antes.

---

## 2. Capa de servicios async sobre localStorage

**Fecha:** 2026-12-08 · **Fase:** 1

**Decisión:** todo el acceso a datos pasa por `src/services/` (`ordersService`, `authService`). Cada función es `async` y regresa una promesa, como una llamada HTTP. Por ahora guardan en `localStorage` y esperan entre 250 y 600 ms antes de responder. Las pantallas siguen leyendo de un Context de React (`OrdersProvider`), que funciona como caché en memoria: manda cada cambio al servicio y, cuando responde, reemplaza el pedido con la versión que regresó.

**Por qué:** cuando llegue la API de Spring Boot solo cambia el cuerpo de las funciones de servicio (de `localStorage` a `fetch`); los componentes no se enteran. Esto es el patrón *repository/gateway* aplicado al frontend. La demora simulada obliga a diseñar desde ahora los estados de carga y de "guardando".

**Otras opciones:**
- *TanStack Query.* Es el estándar para datos de servidor (caché, reintentos, estados automáticos), pero agrega una dependencia y habría que reescribir cómo pide datos cada pantalla. Se puede adoptar después sin cambiar los servicios.
- *Dejar las pantallas llamando a `localStorage` directo.* Más rápido hoy, pero el cambio a la API tocaría todas las pantallas.

**Pregunta de entrevista:** *"¿Por qué el formulario espera la respuesta del servicio antes de navegar, en lugar de actualizar la pantalla al momento (actualización optimista)?"*
Porque el `id` del pedido nuevo lo asigna el servidor y la pantalla de detalle lo necesita. Para cambios pequeños, como marcar entregado, sí se podría actualizar al momento y revertir si falla; aquí se eligió lo simple: se muestra "Guardando…" y se avisa si falla.

---

## 3. Tipos pensados como DTOs de la API

**Fecha:** 2026-12-08 · **Fase:** 1

**Decisión:**
- Los tipos de la app (`src/types/`) usan `Date`. Los DTOs (`src/services/dto.ts`) son el JSON exacto que viajará, con las fechas como texto ISO 8601. Los servicios traducen entre los dos.
- La app manda un `OrderInput` (lo que la persona escribe) y el servidor completa lo demás: `id`, `status`, `createdBy`, `createdAt`, y `paidAt` y `receivedBy` de cada pago. Así la app no puede decir "lo registró otra persona".
- `createdBy` y `receivedBy` son `{ id, name }` en lugar de solo el id, para no tener que buscar nombres en la app.
- `Product` pasó a llamarse `OrderItem` (una línea del pedido). `Product` queda libre para el catálogo de la Fase 5.
- Los ids son texto (UUID). El dinero es `number` en pesos: en Java será `BigDecimal` y Jackson lo manda como número en JSON.
- Los errores son `ServiceError` con un código (`not-found`, `unauthorized`, `invalid`) que corresponde a un estado HTTP (404, 401, 400).

**Por qué:** el cambio al backend será directo. Los DTOs de Java tendrán la misma forma que `OrderDto` y `OrderInputDto`.

**Otras opciones:** usar strings ISO en toda la app (sin `Date`). Es más simple de serializar, pero obliga a convertir en cada pantalla que compara o formatea fechas.

**Pregunta de entrevista:** *"¿Por qué no dejar que el cliente mande `createdBy` o el `id`?"*
Porque nunca hay que confiar en el cliente: cualquiera puede editar la petición. El servidor sabe quién es por el token (JWT) y genera los ids.

---

## 4. Inicio de sesión simulado

**Fecha:** 2026-12-08 · **Fase:** 1

**Decisión:** `authService.login` compara con una contraseña de muestra (`demo`) y guarda un token falso en `localStorage`. Está marcado con `// TODO backend`. La pantalla sigue eligiendo a la persona de una lista.

**Por qué:** la interfaz se puede construir completa sin servidor. En la etapa de backend, Spring Security revisará la contraseña con BCrypt y regresará un JWT.

**Otras opciones:** pedir usuario y contraseña desde ahora. Se decide en la Fase 2, con el rediseño.

**Pregunta de entrevista:** *"¿Dónde guardarías el JWT en el navegador?"*
`localStorage` es simple pero lo puede leer cualquier script de la página (riesgo XSS). Una cookie `HttpOnly` no se puede leer desde JavaScript, pero requiere protección CSRF. Se decidirá en la etapa de backend.

---

## 5. Vitest para la capa de servicios

**Fecha:** 2026-12-08 · **Fase:** 1

**Decisión:** pruebas con Vitest y jsdom en `src/services/*.test.ts` (`npm test`). Cubren crear, editar, pagar, cambiar estado, validaciones, persistencia y sesión.

**Por qué:** usa la misma configuración de Vite. Las mismas pruebas describen el contrato que la API real tendrá que cumplir.

**Otras opciones:** Jest (más configuración con Vite y ESM) o no probar hasta el backend.

**Pregunta de entrevista:** *"¿Qué pruebas y qué no en el frontend?"*
La lógica (servicios, cálculos de pagos) con pruebas unitarias rápidas. Los componentes, con React Testing Library cuando tengan lógica propia. Los flujos completos, con pruebas de punta a punta (Playwright) más adelante.

---

## 6. Firebase fuera, sin modo demo separado

**Fecha:** 2026-12-08 · **Fase:** 1

**Decisión:** se borraron el SDK de Firebase, `firebase-tools`, `firebase.json`, la inicialización, las variables `VITE_FIREBASE_*`, el "modo demo" y los scripts de publicar (Firebase Hosting y Vercel). Se quitó también el aviso de "sin conexión", que dependía de la caché offline de Firestore. La PWA sigue: la app abre sin internet.

**Por qué:** el backend será Spring Boot. El JavaScript de la app bajó de 939 kB a 295 kB. La publicación se decide en la etapa de backend, con opciones gratuitas.

**Pregunta de entrevista:** *"¿Qué perdiste al quitar Firestore?"*
La sincronización en tiempo real entre celulares y el trabajo sin conexión con subida automática. Con una API REST hay que resolverlo aparte: volver a pedir los datos al abrir la app o cada cierto tiempo, y para offline, una cola de cambios en el service worker.
