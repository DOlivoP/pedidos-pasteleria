# Registro de decisiones

Cada entrada dice qué se decidió, por qué, qué otras opciones había y qué podría preguntar un entrevistador.

## 1. Historial de git limpio, sin datos de la pastelería original

8 de diciembre de 2026, entre la Fase 0 y la Fase 1.

### Decisión

El repositorio empieza con un solo commit, "Punto de partida del proyecto". Lo hice en una rama huérfana (`git checkout --orphan`) que después reemplazó a `main`. Antes de ese commit quité los datos de la pastelería de la que nació el proyecto:

- `.firebaserc`, que apuntaba a su proyecto de Firebase. Con ese archivo, `npm run publicar` habría desplegado sobre su hosting.
- `firestore.rules`, que tenía los correos de sus cuentas.
- Las cuentas, la contraseña de muestra y las colonias reales de `src/config.ts` y `src/data/sampleOrders.ts`, que cambié por datos inventados.

La marca (nombre, logo y colores) se queda por ahora y se reemplaza en la Fase 2 con `src/config/brand.ts`.

### Por qué

Es un proyecto nuevo, separado del original, y va a estar en un portafolio público. El historial heredado tenía datos de otra persona y el identificador de un proyecto de Firebase con datos reales. Si solo borraba los archivos en un commit nuevo, el historial los seguía mostrando.

### Otras opciones

Conservar el historial heredado habría sido más honesto sobre el origen, pero dejaba expuestos los datos de la pastelería. Hacer el commit inicial con el código tal como estaba era más simple, pero los correos y el ID del proyecto quedaban en el primer commit. También estaba `git filter-repo`, que reescribe el historial y conserva la evolución; es más complicado y a un proyecto nuevo no le sirve esa evolución.

### Pregunta de entrevista

¿Por qué no basta con borrar un archivo sensible en un commit nuevo?

Porque git guarda cada versión, y cualquiera puede ver el archivo con `git log` o `git show` en un commit anterior. Hay que reescribir el historial (con una rama huérfana o `filter-repo`) y hacer `push --force`. Si el archivo tenía un secreto de verdad, como una llave o una contraseña, además hay que cambiarlo, porque alguien pudo copiarlo antes.

## 2. Capa de servicios async sobre localStorage

8 de diciembre de 2026, Fase 1.

### Decisión

Todo el acceso a datos pasa por `src/services/` (`ordersService` y `authService`). Cada función es `async` y regresa una promesa, igual que una llamada HTTP. Por ahora guardan en `localStorage` y tardan entre 250 y 600 ms en responder.

Las pantallas siguen leyendo de un Context de React (`OrdersProvider`) que funciona como caché en memoria. El Context manda cada cambio al servicio y, cuando este responde, reemplaza el pedido con la versión que regresó.

### Por qué

Cuando llegue la API de Spring Boot, solo cambia el cuerpo de las funciones de servicio, de `localStorage` a `fetch`, y los componentes se quedan igual. Es el patrón repository (o gateway) aplicado al frontend. La demora simulada sirve para diseñar desde ahora los estados de carga y de "guardando".

### Otras opciones

TanStack Query es lo más usado para manejar datos de servidor: trae caché, reintentos y estados de carga. Habría agregado una dependencia y obligado a reescribir cómo pide datos cada pantalla. Se puede adoptar más adelante sin tocar los servicios.

Dejar que las pantallas leyeran `localStorage` directo era más rápido hoy, pero el cambio a la API habría tocado todas las pantallas.

### Pregunta de entrevista

¿Por qué el formulario espera la respuesta del servicio antes de ir al detalle, en lugar de actualizar la pantalla al momento (actualización optimista)?

Porque el servidor asigna el `id` del pedido nuevo y la pantalla de detalle lo necesita en la URL. En cambios pequeños, como marcar un pedido entregado, se podría actualizar al momento y revertir si falla. Elegí lo más simple: el botón dice "Guardando…" y aparece un aviso si algo falla.

## 3. Tipos pensados como DTOs de la API

8 de diciembre de 2026, Fase 1.

### Decisión

Los tipos de la app (`src/types/`) usan `Date`. Los DTOs (`src/services/dto.ts`) tienen la forma exacta del JSON que viajará, con las fechas como texto ISO 8601, y los servicios convierten de un formato al otro.

La app manda un `OrderInput` con lo que la persona escribe, y el servidor llena el resto: `id`, `status`, `createdBy` y `createdAt`, y en cada pago `paidAt` y `receivedBy`. Así la app no puede mandar un pedido como si lo hubiera registrado otra persona.

`createdBy` y `receivedBy` son `{ id, name }` y no solo el id, para que la app no tenga que buscar los nombres.

`Product` pasó a llamarse `OrderItem`, porque es una línea del pedido. El nombre `Product` queda para el catálogo de la Fase 5.

Los ids son texto (UUID). El dinero es un `number` en pesos; en Java será `BigDecimal`, y Jackson lo manda como número en el JSON.

Los errores son `ServiceError` con un código (`not-found`, `unauthorized` o `invalid`) que corresponde a un estado HTTP: 404, 401 o 400.

### Por qué

Para que el cambio al backend sea directo. Los DTOs de Java tendrán la misma forma que `OrderDto` y `OrderInputDto`.

### Otras opciones

Usar texto ISO en toda la app, sin `Date`. Es más fácil de convertir a JSON, pero cada pantalla que compara o formatea fechas tendría que convertirlas.

### Pregunta de entrevista

¿Por qué no dejar que el cliente mande `createdBy` o el `id`?

Porque cualquiera puede modificar una petición, así que el servidor no debe confiar en esos datos. El servidor sabe quién hace la petición por el token (JWT) y genera los ids.

## 4. Inicio de sesión simulado

8 de diciembre de 2026, Fase 1.

### Decisión

`authService.login` compara la contraseña con la del modo muestra (`demo`) y guarda un token falso en `localStorage`. El código está marcado con `// TODO backend`. La pantalla de entrada sigue mostrando una lista de personas para elegir.

### Por qué

Así se puede construir toda la interfaz sin servidor. En la etapa de backend, Spring Security revisará la contraseña con BCrypt y regresará un JWT.

### Otras opciones

Pedir usuario y contraseña desde ahora. Lo decidimos en la Fase 2, con el rediseño.

### Pregunta de entrevista

¿Dónde guardarías el JWT en el navegador?

En `localStorage` es sencillo, pero cualquier script de la página lo puede leer, y eso es un riesgo si hay XSS. Una cookie `HttpOnly` no se puede leer desde JavaScript, aunque obliga a protegerse contra CSRF. Lo decidiremos en la etapa de backend.

## 5. Vitest para la capa de servicios

8 de diciembre de 2026, Fase 1.

### Decisión

Las pruebas usan Vitest y jsdom y están en `src/services/*.test.ts` (se corren con `npm test`). Prueban crear, editar, pagar, cambiar el estado, las validaciones, que los datos sigan ahí al recargar y la sesión.

### Por qué

Vitest usa la misma configuración de Vite. Además, estas pruebas describen lo que la API real tendrá que cumplir.

### Otras opciones

Jest, que necesita más configuración para trabajar con Vite y módulos ES, o no escribir pruebas hasta tener backend.

### Pregunta de entrevista

¿Qué conviene probar en el frontend?

La lógica, como los servicios y los cálculos de pagos, con pruebas unitarias rápidas. Los componentes con React Testing Library cuando tengan lógica propia. Los flujos completos, más adelante, con pruebas de punta a punta en Playwright.

## 6. Quitar Firebase y el modo demo separado

8 de diciembre de 2026, Fase 1.

### Decisión

Borré el SDK de Firebase, `firebase-tools`, `firebase.json`, la inicialización, las variables `VITE_FIREBASE_*`, el "modo demo" y los scripts para publicar en Firebase Hosting y Vercel. También quité el aviso de "sin conexión", que dependía de la copia local de Firestore. La PWA se queda, así que la app abre aunque no haya internet.

### Por qué

El backend será Spring Boot. Sin Firebase, el JavaScript de la app bajó de 939 kB a 295 kB. Dónde publicar se decide en la etapa de backend, buscando opciones gratuitas.

### Pregunta de entrevista

¿Qué perdiste al quitar Firestore?

La sincronización en tiempo real entre celulares y la posibilidad de trabajar sin internet y subir los cambios después. Con una API REST hay que resolver las dos cosas por separado. Para la primera, se pueden volver a pedir los datos al abrir la app o cada cierto tiempo. Para la segunda, hace falta una cola de cambios pendientes en el service worker.

## 7. La marca vive en src/config/brand.ts

9 de diciembre de 2026, Fase 2.

### Decisión

El nombre, el nombre corto, la descripción, el logo y el color del navegador salen de `src/config/brand.ts`. Las pantallas lo importan directo. `vite.config.ts` lo usa para el manifest de la PWA, y un plugin pequeño reemplaza `%BRAND_NAME%` y los demás marcadores en `index.html` al compilar.

Por ahora la marca es neutral: "Mi Pastelería", sin logo. Cuando no hay logo, la app dibuja un círculo con la inicial del nombre. El ícono de la app es un pastel sencillo.

Los colores y las tipografías se quedaron en `src/index.css` hasta elegir la dirección visual. El color principal pasó después a `brand.ts` (decisión 8).

### Por qué

La última etapa del proyecto es que cada pastelería personalice la app. Si el nombre está repetido en el HTML, el manifest y los componentes, cambiarlo es buscar y reemplazar en muchos archivos; con un solo archivo, la personalización solo tiene que cambiar ese objeto (o, con backend, pedirlo a la API).

### Otras opciones

Variables de entorno (`VITE_BRAND_NAME`). Sirven para un valor por despliegue, pero son solo texto, no se pueden revisar con tipos y no sirven cuando la marca venga de la base de datos.

### Pregunta de entrevista

¿Cómo harías que cada pastelería vea su propia marca sin compilar una versión por cliente?

Guardando la marca en la base de datos y pidiéndola al abrir la app (`GET /api/brand`). Los colores se aplican como variables CSS en tiempo de ejecución y el logo se sirve desde el almacenamiento de archivos. El título y el manifest se pueden generar en el servidor, o el manifest se puede servir desde un endpoint.

## 8. Sistema de diseño "Mostrador" y color de marca al arrancar

9 de diciembre de 2026, Fase 2.

### Decisión

De las tres direcciones visuales (Horno, Mostrador y Merengue), Daniel eligió Mostrador: fondo gris muy claro, tarjetas blancas, esquinas medianas, Inter en toda la app y números alineados (`tabular-nums`) para leer horas y montos rápido.

Los tokens de `src/index.css` cambiaron de nombre. Antes describían el color (`rosa-fuerte`, `tinta`, `dorado-oscuro`) y ahora dicen para qué sirven (`primary`, `ink`, `line`, `paid`, `unpaid`). También quité la paleta por defecto de Tailwind con `--color-*: initial`, así que en el código solo se pueden usar los colores de la marca.

El color principal está en `brand.ts` (`primaryColor`). Al arrancar, `applyBrand()` lo escribe en la variable CSS `--brand-primary`. Los tonos derivados (hover, fondo suave y texto sobre fondo suave) se calculan en el CSS con `color-mix`. Medí el contraste en el navegador y todos los pares de texto cumplen AA. El más bajo es el texto blanco sobre el color principal, con 5.47 : 1.

Los estados de carga, vacío y error ahora salen de `src/components/states.tsx` y todas las pantallas los usan. Calendario y Búsqueda no tenían estados de carga ni de error, y Detalle y Editar decían "No encontramos este pedido" aunque el problema fuera la conexión.

### Por qué

Cada pastelería va a usar la app con su propio logo y su color. Sobre una base neutral se ve bien casi cualquier color de marca; el terracota de Horno o el ciruela de Merengue chocarían con muchos logos.

Con el color en una variable CSS que se llena al arrancar, cada pastelería puede tener el suyo sin compilar una versión por cliente. Cuando exista el backend, la app pedirá la marca a la API y llamará `applyBrand()` con ella.

Los nombres por función también importan aquí: si una pastelería elige azul, una clase llamada `bg-rosa-fuerte` pintaría azul y confundiría a quien lea el código.

### Otras opciones

Dejar todos los colores fijos en `index.css`. Es más simple hoy, pero cada pastelería necesitaría su propio build.

Calcular los tonos derivados en JavaScript y escribir cuatro variables en lugar de una. Funciona en navegadores viejos, pero repite en JavaScript algo que CSS ya resuelve, y `color-mix` funciona en todos los navegadores actuales.

### Pregunta de entrevista

¿Qué pasa si una pastelería elige un color principal muy claro, como amarillo?

El texto blanco del botón dejaría de cumplir contraste AA. Por eso `brand.ts` tiene un TODO para el backend: validar el contraste cuando la pastelería elija su color, y rechazarlo o proponer una versión más oscura.

## 9. Entrar con un código en lugar de contraseña

9 de diciembre de 2026, Fase 2.

### Decisión

La pantalla de entrada ya no pide elegir a una persona y escribir una contraseña. Cada persona tiene su cuenta con correo o teléfono: escribe uno de los dos, recibe un código de 6 números y lo escribe en la app. Para crear una cuenta también pone su nombre, y la cuenta se crea hasta que confirma el código.

Como todavía no hay backend, `authService` simula todo en `localStorage`. Genera el código con `crypto.getRandomValues`, lo vence a los 10 minutos, lo invalida después de 5 intentos fallidos y deja pedir otro a los 30 segundos. El código se regresa en `demoCode` y la app lo muestra en un aviso de modo muestra. Ana (`ana@ejemplo.com`) y Luis (`55 1234 5678`) son cuentas de ejemplo que ya existen.

En la misma fase, si una petición responde "no autorizado", `OrdersProvider` llama a `expire()` de la sesión y la app regresa a la entrada con el aviso "Tu sesión terminó. Entra de nuevo.". Antes salía un error rojo que la persona no podía arreglar desde esa pantalla.

### Por qué

En una pastelería varias personas comparten el celular, y las contraseñas se olvidan o terminan apuntadas en un papel. Con un código nadie tiene que recordar nada, y el backend no guarda contraseñas, así que no hay que hashearlas ni ofrecer "olvidé mi contraseña".

La cuenta nueva se crea al confirmar el código para no llenar la base de datos con cuentas de correos mal escritos o ajenos.

### Otras opciones

Correo y contraseña con BCrypt. Es lo más común y lo que CLAUDE.md pide para Spring Security, pero obliga a construir la recuperación de contraseña y deja el problema de las contraseñas compartidas.

Un enlace mágico por correo. Funciona bien en computadora, pero en el celular el enlace suele abrirse en un navegador distinto al de la app instalada, y no sirve para quien entra con teléfono.

Un código fijo (`123456`) en modo muestra. Es más fácil de explicar, pero se parece menos a como funcionará con el backend.

### Pregunta de entrevista

Un código de 6 números tiene un millón de combinaciones. ¿Cómo evitas que alguien lo adivine probando?

Limitando los intentos por código (aquí 5) y venciéndolo en pocos minutos. Con 5 intentos, la probabilidad de acertar es de 5 en un millón. En el backend también se limita cuántos códigos se pueden pedir por contacto y por IP, y el servidor guarda solo el hash del código para que una copia de la base de datos no sirva para entrar.

## 10. Cotizador con lista de precios

9 de diciembre de 2026, Fase 3.

### Decisión

Cada pastelería tiene una lista de precios: cuánto cuesta por persona un pastel redondo o de plancha, cada piso extra, cada cupcake y cada pastel individual, el cargo extra de cada sabor y relleno, tres niveles de decoración, los extras con precio fijo (topper, letrero, flores) y el envío. Se edita en Ajustes, que se abre tocando el logo de la pantalla Hoy.

El formulario del pedido calcula un precio sugerido con esa lista y muestra cómo llegó a él. El precio total se llena solo con el sugerido hasta que alguien lo cambia a mano; desde ese momento se queda el precio escrito, y un botón permite volver al sugerido. Al editar un pedido se respeta el precio que ya se acordó.

Los sabores y rellenos se eligen de la lista. "Otro…" deja escribir uno que no está, y ese no suma al precio. El pedido guarda el nivel de decoración y los nombres de los extras, para que el equipo vea qué lleva sin leer el texto del diseño.

El cálculo vive en `quoteOrder` (`src/utils/quote.ts`), una función pura: recibe el pedido y la lista de precios y regresa el total con su desglose. No lee ni guarda nada.

### Por qué

El precio lo acuerda la pastelería con el cliente, y a veces hay descuentos o cobros especiales. Por eso el cotizador solo sugiere: el campo sigue siendo editable y se guarda el precio acordado.

Que la función sea pura permite probarla sin pantalla ni `localStorage` (tiene 7 pruebas) y pasarla tal cual a Java cuando llegue el backend, donde el servidor debe calcular el mismo sugerido.

El pedido guarda el nombre del sabor y no un id de la lista. Si la pastelería renombra o borra un sabor, los pedidos viejos siguen diciendo lo que el cliente pidió.

Cada piso de un pastel cuenta como una parte igual de las personas. En un pastel de 40 con dos pisos, el sabor del piso de abajo cobra su cargo por 20 personas.

### Otras opciones

Sabor y relleno como texto libre, como antes. Es más simple, pero el cotizador no podría cobrar los sabores más caros.

Mostrar el sugerido solo como referencia, sin llenar el campo. Obliga a copiar el número en cada pedido nuevo, que es el caso más común.

Guardar en el pedido solo el precio final. Así no se sabría después qué decoración y extras se cobraron.

Una pestaña "Precios" en la barra de abajo. La lista se cambia pocas veces y no merece un lugar fijo en una barra que se usa todo el día.

### Pregunta de entrevista

Si alguien manipula la app y manda un precio total más bajo, ¿el backend debe rechazarlo?

No, porque el precio acordado puede ser distinto del sugerido. Lo que sí hace el backend es recalcular el sugerido con su propia copia de la lista de precios, guardarlo junto al pedido y, cuando haya roles, dejar que solo el admin guarde un precio por debajo del sugerido o ver un reporte de pedidos con descuento. El sugerido que vale es el que calcula el servidor, no el que mandó la app.

## 11. Link público y bandeja de solicitudes

9 de diciembre de 2026, Fase 4.

### Decisión

Cada pastelería tiene un link (`#/p/mi-pasteleria`) que puede pegar en su WhatsApp, Facebook o Instagram. El cliente lo abre sin cuenta, elige qué quiere con los mismos productos, sabores y extras que usa la pastelería, ve un precio aproximado y lo manda.

Lo que manda se guarda como una solicitud (`OrderRequest`) y llega a la pestaña Solicitudes, que muestra un número cuando hay nuevas. Desde ahí la pastelería la acepta, con lo que se abre "Nuevo pedido" con todo lo que escribió el cliente para ajustar el precio y registrar el anticipo, o la rechaza. En los dos casos aparece "Avisar por WhatsApp" con un mensaje ya escrito.

Al guardar el pedido, `createOrder` recibe `requestId`: crea el pedido y marca la solicitud como aceptada en el mismo paso. Si la solicitud ya se revisó, responde `conflict`.

El precio aproximado lo calcula `submitRequest` con la lista guardada. El formulario también lo calcula para mostrarlo, pero el servicio no recibe ese número.

### Por qué

Un pedido ocupa lugar en el calendario y en el trabajo del día, así que nadie de fuera debe poder crearlo directo. Separar la solicitud del pedido también separa los permisos en el backend: el endpoint público solo puede crear solicitudes, y todo lo demás pide sesión.

Aceptar y crear el pedido en una sola llamada evita que quede un pedido sin su solicitud marcada, o una solicitud aceptada sin pedido, si algo falla a la mitad. En Spring eso será un método con `@Transactional`.

El aviso por WhatsApp lo manda la persona desde su teléfono con un link `wa.me`. Es gratis y no necesita backend; la API de WhatsApp Business cobra por mensaje.

### Otras opciones

Que el cliente creara un pedido con estado "por confirmar". Hay una tabla menos, pero cada pantalla de pedidos tendría que filtrar los no confirmados y el endpoint público podría escribir en la tabla de pedidos.

Aceptar con un botón que cree el pedido con el precio aproximado. Es más rápido, pero es fácil olvidar ajustar el precio o registrar el anticipo.

Mostrar las solicitudes en un aviso dentro de Hoy, sin pestaña. Ocupa menos lugar, pero las solicitudes se revisan todos los días y el aviso se pierde entre los pedidos.

### Pregunta de entrevista

El endpoint para crear solicitudes no pide sesión. ¿Cómo evitas que alguien lo llene de basura?

Con un límite de solicitudes por IP y por teléfono en un periodo (por ejemplo, con Bucket4j en Spring), validando todo con Bean Validation, sin aceptar precios del cliente y con un campo oculto que un bot llena y una persona no. Si aun así llega spam, se agrega un captcha gratuito como Cloudflare Turnstile. La pastelería además revisa cada solicitud antes de que sea pedido, así que el daño se queda en la bandeja.

## 12. Catálogo con fotos guardadas en el navegador

9 de diciembre de 2026, Fase 5.

### Decisión

La pastelería arma un catálogo en Ajustes → Catálogo. Cada modelo tiene foto, nombre, descripción y lo que lleva (productos, decoración y extras). El precio no se guarda: se calcula con la lista de precios cada vez que se muestra, así que cambia solo cuando la pastelería sube sus precios.

Si hay modelos visibles, el link para clientes abre en el catálogo. El cliente toca uno, ve qué lleva y el precio aproximado, y con "Quiero uno así" llega al formulario ya lleno. También puede armar su pedido desde cero y subir una foto de referencia.

Las fotos se manejan aparte de los datos:

- Antes de subirse, el navegador las reduce con un `<canvas>` a 1200 px por el lado más largo y las convierte a JPEG con calidad 0.8. Una foto de celular de varios megas queda en unos cientos de KB.
- `photosService` las guarda en IndexedDB y regresa un id. Los modelos, solicitudes y pedidos guardan solo ese id (`photoId`, `referencePhotoId`, `photos`).
- Cuando una foto pasa de un lugar a otro (de la solicitud al pedido, o de un pedido al catálogo) se copia. Cada dueño borra la suya sin afectar a los demás.
- Al cambiar la foto de un modelo, o al borrarlo, el servicio borra la foto que ya nadie usa.

El pedido tiene dos grupos de fotos: referencia (cómo lo quieren) y terminado (cómo quedó). Una foto del pastel terminado se puede mandar al catálogo con un botón, y el formulario del modelo se abre con lo que llevaba ese pedido.

### Por qué

`localStorage` guarda unos 5 MB y solo texto. Tres o cuatro fotos en base64 lo llenarían. IndexedDB guarda datos binarios y aguanta cientos de megas, y se usa con la misma forma que tendrá la API: subir un archivo, recibir un id.

Reducir la foto en el navegador ahorra datos móviles al cliente y espacio al servidor. El backend va a revisar el tamaño de todos modos, porque nadie está obligado a usar nuestro formulario.

Copiar en lugar de compartir la foto evita llevar la cuenta de quién la usa. Ocupa un poco más de espacio, pero borrar es seguro y el código es más simple.

Calcular el precio del modelo con la lista evita precios viejos en el catálogo. Un precio guardado habría que actualizarlo a mano en cada modelo.

### Otras opciones

Guardar las fotos en base64 dentro de `localStorage`. Es lo más fácil, pero se llena pronto y cada lectura de pedidos cargaría todas las imágenes.

Compartir una sola foto entre el modelo y los pedidos, con un contador de referencias. Ahorra espacio, pero cada borrado tiene que revisar quién más la usa, y un error deja fotos huérfanas o borra una que sí se usaba.

Mandar la foto original y que el servidor la reduzca. Es más confiable en todos los teléfonos, pero el cliente gasta más datos y la subida tarda más con mala señal.

### Pregunta de entrevista

En Spring, ¿dónde guardarías las fotos y cómo las servirías?

En un almacenamiento de objetos como S3 o Cloudflare R2 (R2 tiene capa gratuita), no en PostgreSQL. La base guarda el id, el tipo y el tamaño. El controlador recibe `MultipartFile`, revisa el tipo y el tamaño con `spring.servlet.multipart.max-file-size`, y sube el archivo. Para mostrarla, el servidor da una URL firmada que vence en unos minutos, así el navegador la baja directo del almacenamiento sin pasar por la API.

## 13. Arranque del backend: Spring Boot 4.2, Docker Compose y un endpoint de salud

9 de diciembre de 2026, Fase 7.

### Decisión

El repositorio se dividió en `frontend/` (la app de React, movida con `git mv` para conservar su historial) y `backend/` (la API). En la raíz quedan `docs/`, `docker-compose.yml` y `.env.example`.

El backend se generó con Spring Initializr: Java 21, Maven Wrapper, Spring Boot 4.2.0 y el paquete `com.pedidosautomaticos.api`. Trae Spring Web, Spring Data JPA, el driver de PostgreSQL, Flyway y Bean Validation.

PostgreSQL 18 corre en Docker Compose, abierto solo para esta computadora (`127.0.0.1`) y con los datos en un volumen. La contraseña vive en `.env`, que Git ignora; Docker Compose y Spring leen el mismo archivo.

El primer endpoint es `GET /api/health`: responde 200 si PostgreSQL contesta a `SELECT 1` y 503 si no. Tiene controlador, servicio y DTO, igual que tendrán los demás.

### Por qué

El plan decía Spring Boot 3, pero Spring Initializr ya no lo ofrece porque su soporte gratuito terminó. Empezar con una versión sin parches de seguridad no tiene sentido en un proyecto nuevo. Spring Boot 4 cambia poco para este proyecto: los paquetes de prueba se separaron por módulo (`spring-boot-starter-webmvc-test`) y usa Jackson 3.

`ddl-auto=validate` hace que Hibernate solo revise que las tablas coincidan con las entidades. Las tablas las crea Flyway con scripts versionados, así cada cambio queda en el historial y se aplica igual en todas las computadoras.

`open-in-view=false` cierra la conexión a la base al terminar el servicio. Si queda abierta hasta escribir la respuesta, un controlador puede disparar consultas sin que nadie lo note.

El endpoint de salud es la pieza más chica que recorre todas las capas: HTTP, controlador, servicio y base de datos. Sirve para comprobar que la configuración funciona antes de escribir tablas.

### Otras opciones

Spring Boot 3.5 escrito a mano en el `pom.xml`. Se puede descargar todavía, pero ya no recibe parches gratuitos.

PostgreSQL instalado directo en Windows. Es más ligero, pero las pruebas de la Fase 8 usan Testcontainers, que necesita Docker, y en las empresas casi siempre se trabaja con Docker Compose.

Spring Boot Actuator para la salud (`/actuator/health`). Es lo que se usa en producción y revisa la base sin escribir código. Lo dejamos para más adelante porque aquí el objetivo era ver las capas por dentro; cuando se agregue, el endpoint propio puede desaparecer.

La prueba `contextLoads` que trae Initializr arranca toda la app y necesita una base de datos. Se quitó por ahora y vuelve en la Fase 8 con Testcontainers.

### Pregunta de entrevista

¿Qué diferencia hay entre `@WebMvcTest` y `@SpringBootTest`?

`@WebMvcTest` arranca solo la capa web: controladores, filtros y la conversión a JSON. Es rápida y no necesita base de datos; los servicios se reemplazan con `@MockitoBean`. `@SpringBootTest` arranca la aplicación completa con todos sus beans, así que prueba que todo encaje, pero es más lenta y necesita todo lo que la app usa, como la base de datos.

## 14. Tablas de pedidos: una tabla para los tres tipos de producto

9 de diciembre de 2026, Fase 8.

### Decisión

Las primeras tablas son `shops`, `users`, `orders`, `order_items`, `cake_tiers`, `order_extras` y `payments`. Las crean dos migraciones de Flyway (`V1` y `V2`) y Hibernate solo valida que las entidades coincidan con ellas.

Los tres tipos de producto (pastel, cupcakes e individuales) viven en una sola tabla, `order_items`, con una columna `kind`. En Java son clases que heredan de `OrderItem` con la estrategia `SINGLE_TABLE`. Una regla `CHECK` obliga a que cada tipo llene sus columnas y deje vacías las del otro. Los pisos de un pastel van en `cake_tiers`.

El cliente va dentro de `orders` (un `@Embeddable` en Java), igual que la forma de entrega.

`shops` y las tablas que se consultan solas (`users` y `orders`) llevan `shop_id`. Las tablas hijas no lo llevan, porque pertenecen a un pedido y el pedido ya dice de qué pastelería es. Todas las búsquedas del repositorio de pedidos piden el `shopId`.

Otras reglas del esquema:

- Ids `UUID`, generados por Hibernate.
- Dinero en `NUMERIC(10,2)`, que en Java es `BigDecimal`.
- Fechas en `TIMESTAMPTZ`, que en Java es `Instant`. La zona horaria de cada pastelería se guarda en `shops`.
- Enums como texto con `CHECK`, que en Java es `@Enumerated(STRING)`.
- Extras con el nombre copiado.
- Una columna `version` para el bloqueo optimista.

### Por qué

Con una sola tabla, "cuántos pasteles de chocolate hay esta semana" es una consulta normal de SQL, y PostgreSQL revisa cada fila con la regla `CHECK`. Las pruebas confirman que la base rechaza un pastel sin personas aunque Java lo deje pasar.

El cliente dentro del pedido refleja cómo trabaja hoy la app: no hay una lista de clientes, cada pedido trae nombre y teléfono.

El bloqueo optimista evita que una persona pise sin darse cuenta los cambios de otra. Es el caso común en una pastelería: dos personas abren el mismo pedido en sus teléfonos.

### Otras opciones

Guardar los productos como JSON en una columna `JSONB`. Es más rápido de escribir, pero los datos quedan escondidos en un texto: PostgreSQL no puede revisar sus reglas y consultarlos es más difícil.

Una tabla por tipo de producto (`JOINED` o `TABLE_PER_CLASS` en JPA). Evita las columnas vacías, pero cada lectura necesita uniones o consultas extra, y con solo tres tipos parecidos no vale la pena.

Una tabla `customers`. Permitiría ver el historial de cada cliente; queda como mejora para después.

`ENUM` de PostgreSQL en lugar de texto con `CHECK`. Ocupa menos, pero agregar o quitar valores necesita sentencias especiales y Hibernate los maneja peor.

### Pregunta de entrevista

¿Qué es el bloqueo optimista y cuándo usarías el pesimista?

El optimista asume que los choques son raros. Cada fila tiene una versión; al guardar, la actualización incluye `WHERE version = ?`, y si otra persona guardó antes no se actualiza nada y la app recibe un error para avisar. No bloquea a nadie mientras se edita. El pesimista bloquea la fila al leerla (`SELECT ... FOR UPDATE`) hasta que termina la transacción. Conviene cuando los choques son frecuentes y caros, como descontar inventario o apartar un asiento, y siempre con transacciones cortas.

## 15. API de pedidos: DTOs con records, errores con ProblemDetail y dos modos en el frontend

10 de diciembre de 2026, Fase 9.

### Decisión

La API de pedidos (`/api/orders`) responde con el mismo JSON que ya usaba el frontend en `localStorage`. Los DTOs son records de Java. Los productos y la forma de entrega son `sealed interface`, y Jackson elige el record por el campo `kind` o `method`. Los enums viajan con los nombres de la app (`in-person`, `pending`) y `ApiEnums` los traduce a los de la base (`IN_PERSON`, `PENDING`).

Bean Validation revisa los datos sueltos (que haya nombre, que el precio sea positivo). `OrderService` revisa las reglas que dependen del pedido guardado: el anticipo no pasa del precio, el precio no queda debajo de lo pagado y un pago no pasa de lo que falta. Los errores pasan por un `@RestControllerAdvice` que responde `ProblemDetail` con el mensaje en español.

Al editar, la app manda la `version` que tenía. Si ya no es la de la base, la API responde 409. Si dos peticiones chocan al mismo tiempo, `@Version` lo detecta y también responde 409.

Tres decisiones de esta fase:

1. **Quién hace la petición.** Una interfaz `CurrentUserProvider`. Por ahora la implementa `DemoCurrentUserProvider`, que siempre regresa a Ana. En la Fase 10 se cambia por una que lea el JWT.
2. **Cómo cambia el frontend.** Con `VITE_API_URL` la app usa la API; sin ella, el modo muestra de siempre. En desarrollo, Vite manda `/api` a `localhost:8080`.
3. **Datos de ejemplo.** `DevDataSeeder`, una clase que solo existe con el perfil `dev` y crea los datos si la base está vacía, con fechas contadas desde hoy.

### Por qué

Con el mismo JSON, en React solo cambió la capa de servicios. Las pantallas no se tocaron, salvo para mandar la versión al editar.

Las reglas de los DTOs se copiaron del formulario de la app. Al probar en el navegador apareció una diferencia que las pruebas no vieron: la app deja el relleno, el sabor y el teléfono vacíos, y la API los rechazaba. Ahora la API acepta lo mismo que la app.

La interfaz `CurrentUserProvider` deja el cambio de la Fase 10 en un solo lugar. Los servicios piden "el usuario actual" y no saben de dónde sale.

Con los dos modos, la demo pública sigue funcionando sin servidor y las pruebas del frontend no necesitan Java.

Las fechas de los datos de ejemplo se calculan al arrancar. Con fechas fijas en SQL, en un mes todos los pedidos serían viejos y la pantalla de hoy estaría vacía.

### Otras opciones

Mandar el usuario en un encabezado (`X-User-Id`). Es fácil de probar con curl, pero cualquiera podría hacerse pasar por otra persona y habría que quitarlo después.

Reemplazar el modo muestra por la API. Hay menos código, pero la demo dejaría de funcionar sin servidor.

Los datos de ejemplo como migración de Flyway en una carpeta solo para desarrollo. Las fechas quedarían fijas.

MapStruct para los mapeadores. Ahorra código, pero genera clases que no se ven, y en este proyecto conviene ver cada campo.

Responder errores con un formato propio (`{ code, message }`). `ProblemDetail` es un estándar (RFC 9457) que Spring ya trae.

### Pregunta de entrevista

¿Por qué los controladores regresan DTOs y no las entidades?

Por cuatro razones. La entidad tiene datos que no deben salir, como el correo de quien registró el pedido. Las relaciones `LAZY` fallan al convertirse a JSON fuera de la transacción, o disparan consultas de más. El JSON queda atado a las tablas: cambiar una columna rompería la app. Y la entidad tiene reglas propias (constructores, métodos como `addPayment`) que no encajan con lo que manda el cliente. Con DTOs, la API y la base cambian cada una por su lado, y el mapeador es el único lugar que conoce las dos.

## 16. Inicio de sesión: código de un solo uso, JWT y Spring Security

10 de diciembre de 2026, Fase 10.

### Decisión

Se entra sin contraseña. La persona pide un código de 6 dígitos para su correo o su teléfono y lo escribe en la app. La tabla `login_codes` guarda el hash del código con BCrypt, cuándo vence (10 minutos), cuándo se puede pedir otro (30 segundos) y cuántos intentos fallidos van. Al quinto intento fallido, el código se borra.

Si el código es correcto, la API regresa un JWT firmado con HS256. Lleva el id de la persona en `sub` y el de su pastelería en el claim `shop`, y dura 30 días. La llave sale de `JWT_SECRET` en el `.env`. Spring Security revisa el token en cada petición, y `JwtCurrentUserProvider` reemplaza a `DemoCurrentUserProvider` sin que `OrderService` cambie.

Cuatro decisiones de esta fase:

1. **El JWT con lo que trae Spring.** `spring-boot-starter-security-oauth2-resource-server`, que usa la librería Nimbus. Firmamos con `NimbusJwtEncoder` y Spring valida firma y vencimiento sin que escribamos el filtro.
2. **Cómo llega el código.** Una interfaz `CodeSender`. Por ahora `LogCodeSender` lo escribe en el log, y con el perfil `dev` la respuesta trae `demoCode`. Para mandar correos de verdad se escribe otra clase.
3. **Crear cuenta crea la pastelería.** El registro pide el nombre de la pastelería y genera el `slug` a partir de él (`pasteleria-dona-lupe`, y si ya existe, `-2`). La cuenta y la pastelería se crean hasta que se confirma el código.
4. **Avisar si la cuenta no existe.** `POST /api/auth/code` responde 404 con "No hay una cuenta con ese correo". Deja saber a un extraño qué correos están registrados. Se aceptó porque al equipo de una pastelería le ayuda saber que se equivocó al escribir, y el límite de peticiones de la Fase 11 lo hace más lento de explotar.

### Por qué

Para una pastelería, la contraseña es un problema: se comparte en el grupo de WhatsApp o se olvida. El código llega al correo o al teléfono de cada persona, y nadie tiene que recordar nada.

El intento fallido tenía una trampa. `verify` es `@Transactional`, y cuando lanza una excepción Spring deshace la transacción completa, incluido el intento que se acababa de sumar. Así se podían probar el millón de códigos posibles sin límite. Se arregló con `@Transactional(noRollbackFor = InvalidRequestException.class)`, y hay una prueba de integración que lo revisa contra PostgreSQL. Al quitar `noRollbackFor`, esa prueba falla.

El JWT evita guardar sesiones en el servidor. Cada petición trae su token y la API lo revisa con la llave, sin consultar la base. Por eso se desactivó CSRF: ese ataque usa las cookies que el navegador manda solo, y el token va en un header que la app agrega a mano.

El 401 de Spring Security pasa en los filtros, antes del controlador, así que `@RestControllerAdvice` no lo ve. `ProblemAuthenticationEntryPoint` arma el mismo `ProblemDetail` en español para que la app lo lea igual que los demás errores.

### Otras opciones

La librería jjwt con un filtro propio. Es lo que muestran muchos tutoriales, pero es más código de seguridad escrito a mano.

Contraseña con BCrypt. Es el camino clásico, pero para este equipo es más difícil de usar, y suma "olvidé mi contraseña", que de todos modos necesita mandar un código.

Sesión en el servidor con una cookie `HttpOnly`. JavaScript no puede leer la cookie, y eso protege mejor si alguien mete código en la página (XSS). A cambio pide protección CSRF y guardar sesiones. Hoy el token vive en `localStorage`; si la app crece, es lo primero que conviene revisar.

Un token corto (15 minutos) con un refresh token. Es más seguro si roban el token, pero agrega otra tabla y otro endpoint. Con 30 días, un token robado sirve un mes y no hay forma de apagarlo antes, salvo cambiar `JWT_SECRET`, que cierra la sesión de todos.

Mandar correos desde ahora con un SMTP gratuito. Implica otra cuenta externa y otra credencial, y cada prueba manual dependería de revisar el correo.

Responder siempre "si hay una cuenta, te mandamos el código". Es más seguro y menos claro para quien escribió mal su correo.

### Pregunta de entrevista

¿Qué pasa si alguien cambia el `shop` dentro de su JWT para ver los pedidos de otra pastelería?

Puede cambiarlo, porque los datos de un JWT van en Base64 y no están cifrados. Pero la firma se calculó sobre los datos originales con una llave que solo tiene el servidor. Al cambiar un solo carácter, la firma ya no coincide, y Spring rechaza el token con un 401 antes de llegar al controlador. Por eso el JWT puede llevar el id de la pastelería sin consultar la base, y por eso la llave nunca debe subirse al repositorio.

## 17. Lista de precios, solicitudes y límite de peticiones

10 de diciembre de 2026, Fase 11.

### Decisión

La lista de precios, el link público y la bandeja de solicitudes ya viven en la API. Cuatro decisiones:

1. **Lista de precios en tablas normales.** `price_lists` tiene una fila por pastelería con los precios fijos (por persona, por pieza, decoración, envío). Los sabores, rellenos y extras van en `price_options`, mapeada con `@ElementCollection` y `@OrderColumn` para guardar el orden. La restricción que impide nombres repetidos es `DEFERRABLE INITIALLY DEFERRED`.
2. **Solicitudes con su contenido en JSONB.** `order_requests` tiene columnas para lo que se filtra u ordena (pastelería, estado, fecha de entrega, cuándo llegó) y una columna `content` de tipo JSONB con los productos, la decoración, los extras, el diseño y la entrega.
3. **Límite de peticiones en memoria.** Bucket4j guarda una cubeta de fichas por IP o por teléfono en un caché de Caffeine. Mandar solicitudes: 5 por hora por IP y 3 por teléfono. Pedir código: 10 por hora por IP. Al pasarse, la API responde 429.
4. **Sin fotos ni catálogo por ahora.** Con la API, el formulario público no pide foto y `catalog` llega vacío. Las fotos y el catálogo llegan en la Fase 12.

Aceptar una solicitud no tiene endpoint propio: es `POST /api/orders` con `requestId`. Crear el pedido y marcar la solicitud pasan en la misma transacción.

### Por qué

Los precios se editan seguido y la API los usa para calcular el precio de cada solicitud. En tablas normales, PostgreSQL rechaza montos negativos y nombres repetidos aunque falle una validación de Java. La restricción es `DEFERRABLE` por cómo Hibernate guarda una lista ordenada: si intercambias dos sabores de lugar, actualiza las filas una por una, y a la mitad del cambio las dos dicen "Chocolate". Con `DEFERRABLE`, PostgreSQL revisa los nombres al hacer commit y no en cada fila. Hay una prueba que intercambia dos sabores; sin `DEFERRABLE` falla con "duplicate key".

Una solicitud, en cambio, nunca se edita. Se lee entera en la bandeja y, al aceptarla, sus datos se copian a un pedido, que sí tiene tablas normales. Repetir para ella las tablas de productos y pisos sería mucho código para datos que solo se leen. El JSONB guarda la misma forma que usa la app, y PostgreSQL revisa que sea JSON válido.

El precio estimado lo calcula `QuoteCalculator` en el servidor con la lista guardada, con la misma regla que `quote.ts`. El formulario es público, así que cualquiera puede mandar el precio que quiera; la API lo ignora.

Aceptar en un solo POST arregla un problema del modo muestra: antes el navegador creaba el pedido y luego marcaba la solicitud, y si fallaba el segundo paso quedaba un pedido con su solicitud todavía "nueva". `@Version` en la solicitud cubre el otro caso: si dos personas la aceptan al mismo tiempo, una recibe 409 y no se crea un segundo pedido.

Los endpoints públicos no piden sesión, así que cualquiera puede llenarlos de basura. El límite en memoria fue la opción más simple que cubre eso hoy:

- Un atacante no puede reiniciar la API, así que perder los contadores al reiniciar no le sirve.
- Con varias copias de la API, cada una lleva su propio contador y el límite real se multiplica por el número de copias. Con dos copias, son 10 solicitudes por hora en vez de 5. Sigue frenando a quien manda miles.
- Guardar contadores en la base significa una escritura por cada petición. Durante una inundación, esa carga cae justo sobre la base que se quiere proteger.
- Bucket4j tiene módulos para PostgreSQL y Redis. Para compartir los contadores basta con mover las cubetas a uno de ellos; la regla queda igual.

El momento de cambiar es cuando el código se mande por SMS: ahí cada código cuesta dinero, y un límite que se multiplica o se reinicia ya es un gasto.

### Otras opciones

Guardar la lista de precios entera como JSONB. Es menos código, pero la base ya no revisaría nada.

Tablas normales para las solicitudes, iguales a las de pedidos. Más consultas posibles, pero el doble de mapeo para datos que no cambian.

Contadores del límite en una tabla de PostgreSQL. Sobreviven reinicios y se comparten entre copias, con el costo de escribir en la base en cada petición.

Un endpoint `POST /api/requests/{id}/accept` que reciba el pedido. Funciona igual, pero duplica la validación de `POST /api/orders`.

### Pregunta de entrevista

La API corre detrás de un proxy, como en casi cualquier hosting. ¿Qué pasa con el límite por IP?

`getRemoteAddr()` regresa la IP de quien abrió la conexión, y detrás de un proxy esa es la del proxy. Todos los clientes parecerían la misma IP y el quinto cliente de la hora quedaría bloqueado. Hay que configurar `server.forward-headers-strategy` para que Spring lea la IP real del header `X-Forwarded-For`, y solo confiar en ese header cuando viene del proxy. Si la API lo leyera de cualquiera, un atacante mandaría una IP distinta en cada petición y nunca llegaría al límite.

## 18. Fotos en un almacenamiento S3 (SeaweedFS) y servidas por la API

10 de diciembre de 2026, Fase 12.

### Decisión

Los archivos de las fotos viven en un almacenamiento compatible con S3. En desarrollo es SeaweedFS, en Docker Compose junto a PostgreSQL. La API habla con él a través del SDK oficial de AWS para Java, detrás de la interfaz `PhotoStorage`. La tabla `photos` guarda solo la ruta del archivo, su tipo, su tamaño y si alguien la usa.

Las fotos se ven a través de la API, con `GET /api/photos/{id}`. Ese endpoint decide quién ve cada foto: las de modelos visibles del catálogo son públicas y las demás solo las ve su pastelería.

Para que la base y el almacenamiento no se desacomoden, los archivos se borran hasta que se sabe cómo terminó la transacción, con `@TransactionalEventListener`. Las fotos que nadie usa en un día se borran cada noche con `@Scheduled`.

### Por qué

El plan original era MinIO. Su versión gratuita dejó de recibir mantenimiento en 2026: el repositorio se archivó en abril y las imágenes oficiales salieron de Docker Hub en septiembre. Usar una pieza sin parches de seguridad en el proyecto principal del portafolio no tenía sentido. SeaweedFS es gratis (licencia Apache 2.0), sigue activo y su comando `mini` arranca todo en un solo contenedor. Con las variables `AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY` rechaza cualquier petición sin firmar.

El código no sabe que es SeaweedFS: usa el protocolo S3, que hablan casi todos los proveedores. Al publicar, cambiar a otro servicio compatible es cambiar `S3_ENDPOINT` y las llaves del `.env`. Si un día hay que irse de S3, solo cambia `S3PhotoStorage`.

Servir las fotos desde la API deja la regla de permisos en un solo lugar, junto a las demás reglas de seguridad. La app pide cada foto con `fetch` y el token, porque un `<img src>` no puede mandar headers. La foto llega como `Blob` y se muestra con `URL.createObjectURL`. Como una foto nunca cambia (una foto nueva siempre tiene otro id), la respuesta lleva `Cache-Control: max-age=86400, private` y el navegador no la vuelve a pedir en un día.

La parte delicada es que PostgreSQL y SeaweedFS son dos sistemas. Una transacción de la base no puede deshacer un archivo ya subido. Si la API sube un archivo y luego la transacción falla, queda un archivo que nadie puede ver. Si borra un archivo y luego la transacción falla, la fila regresa apuntando a un archivo que ya no existe. Por eso `PhotoService` no borra archivos directamente: publica un evento, y `PhotoFileListener` lo atiende en la fase correcta. Un archivo recién subido se borra solo si la transacción se deshace (`AFTER_ROLLBACK`); el archivo de una foto descartada se borra solo cuando la transacción se confirma (`AFTER_COMMIT`). Hay una prueba para cada caso, y la del rollback falla si el listener escucha la fase equivocada.

El tipo de archivo lo decide el servidor leyendo los primeros bytes (JPEG empieza con `FF D8 FF`, PNG con `89 50 4E 47`). El `Content-Type` del navegador lo escribe quien manda la petición. Si la API confiara en él, alguien podría subir un HTML diciendo que es una foto, y la API lo regresaría como página.

Dos reglas `UNIQUE` son `DEFERRABLE`, como la de la lista de precios (decisión 17). Al mover un modelo, dos filas intercambian su posición. Al quitar una foto de en medio de un pedido, Hibernate recorre las siguientes con `UPDATE` y a la mitad una foto aparece dos veces. Hay una prueba que quita la primera de tres fotos; sin `DEFERRABLE` falla con "duplicate key".

### Otras opciones

Guardar las fotos en PostgreSQL, en una columna `bytea`. Es lo más simple: un solo servicio, y los respaldos de la base incluyen las fotos. Con fotos de 300 KB alcanzaría para una pastelería, pero la base crece rápido, cada respaldo se vuelve pesado, y no es lo que se espera ver en una entrevista.

Guardar los archivos en el disco del servidor. Sencillo en desarrollo, pero los hostings gratuitos suelen borrar el disco en cada despliegue, y con dos copias de la API cada una tendría fotos distintas.

URLs firmadas que apunten directo al almacenamiento. Le quitan trabajo a la API, porque los bytes no pasan por ella, pero la URL sirve para cualquiera que la tenga hasta que vence, y el almacenamiento tendría que estar expuesto a internet. Para el volumen de una pastelería no vale la complejidad.

Garage o RustFS en lugar de SeaweedFS. Garage usa licencia AGPL; RustFS es más nuevo. Las dos hablan S3, así que cambiar sería solo de configuración.

### Pregunta de entrevista

Subes la foto a S3 y luego guardas la fila en la base dentro de una transacción. ¿Qué pasa si la transacción falla al hacer commit?

El archivo ya está en S3 y la fila no existe: nadie puede llegar a él, pero ocupa espacio para siempre. La solución aquí es registrar un evento al subir el archivo y borrarlo en la fase `AFTER_ROLLBACK`. Aun así puede quedar alguno si el proceso se cae justo en medio, porque el listener nunca llega a correr. Para eso sirve una limpieza periódica que compare el bucket con la tabla; este proyecto todavía no la tiene. Es el mismo problema de cualquier operación que toca dos sistemas, y la respuesta corta es que no hay transacción que los cubra a los dos: se diseña para que el error deje basura inofensiva y algo la limpie después.

## 19. La marca de cada pastelería: columnas en `shops`, logo como foto y contraste revisado en la API

10 de diciembre de 2026, Fase 13.

### Decisión

Cada pastelería cambia su nombre, el final de su link, su color principal y su logo en Ajustes > Personalizar. Cuatro decisiones:

1. **Columnas en `shops`.** La migración V6 agrega `primary_color` y `logo_photo_id` a la tabla que ya tenía el nombre y el slug.
2. **El logo es una foto.** Se sube con `POST /api/photos`, igual que la de un modelo, y `PUT /api/shop/brand` la marca como usada. Los logos se ven sin sesión, como las fotos del catálogo visible.
3. **El contraste lo revisa la API.** `BrandColors` calcula la razón de contraste entre el color y el blanco con la fórmula de WCAG 2.1 y rechaza con 400 lo que quede debajo de 4.5. La app ofrece ocho colores probados, un selector libre y la misma cuenta en `brandRules.ts` para avisar antes de guardar.
4. **El slug se puede cambiar.** La API revisa el formato (minúsculas, números y guiones) y responde 409 si otra pastelería ya lo usa. La app avisa que el link anterior dejará de funcionar.

En la app, `BrandProvider` guarda la marca para todas las pantallas. Arranca con la última que vio el dispositivo y la cambia por la de la API al entrar. `brand.ts` se queda con los valores de una pastelería nueva.

### Por qué

Una pastelería tiene una sola marca. Una tabla `shop_brands` aparte sería una relación uno a uno que obliga a un JOIN en cada lectura y no separa nada que cambie por su cuenta.

El logo necesita lo mismo que las fotos de la Fase 12: subirse, revisar que sea una imagen de verdad, guardarse en SeaweedFS, verse sin sesión y borrarse sin dejar archivos sueltos. Reusarlas fue agregar `shops.existsByLogoPhotoId` a la regla de quién ve cada foto y llamar a `attach` y `discard` al guardar la marca. El navegador guarda el logo en PNG, no en JPEG como las fotos, porque JPEG no tiene transparencia y el fondo saldría negro.

El color principal pinta los botones, que llevan texto blanco. Con un rosa pastel el contraste es de 1.4 a 1 y "Guardar pedido" casi no se ve. La app ya avisa, pero el formulario no es la única forma de llamar a la API, así que la regla también vive en el servidor, como el precio de la Fase 11. La base no la revisa: una restricción `CHECK` puede validar que el formato sea `#rrggbb`, pero la cuenta de luminancia en SQL sería ilegible.

Cambiar el slug rompe los links que la pastelería ya compartió. Se permite igual porque el slug sale del nombre con el que se creó la cuenta, y si alguien escribió mal su nombre o cambió de marca, no debería quedarse con un link equivocado para siempre. La API revisa antes de guardar si el slug está libre, y la restricción `UNIQUE` cubre el caso raro de dos pastelerías que lo piden al mismo tiempo: el `DataIntegrityViolationException` se convierte en el mismo 409.

La marca se guarda en el dispositivo porque la pantalla de entrada aparece antes de saber quién va a entrar. Sin esa copia, la app mostraría "Mi Pastelería" a una pastelería que ya subió su logo. Si en el mismo celular entra alguien de otra pastelería, ve la marca anterior un momento, hasta que llega la suya de la API.

Hay algo que no se personaliza: el ícono y el nombre de la app instalada. Salen de `vite.config.ts` al compilar y son los mismos para todas. Para hacerlos por pastelería, la API tendría que servir un manifest distinto por slug.

### Otras opciones

Una tabla `shop_brands`. Tendría sentido si la personalización creciera mucho (tipografías, textos, varios colores), y aun así se podría separar en ese momento con una migración.

Un endpoint propio para el logo. Duplicaría la validación y el almacenamiento de las fotos.

Solo los ocho colores, sin selector libre. Es más simple y no necesita la cuenta de contraste, pero deja fuera a la pastelería cuyo color de marca no está en la lista.

Aceptar cualquier color y oscurecerlo hasta que pase. Le cambia el color al admin sin preguntarle, y el que ve en la app ya no es el que escogió.

Dejar el slug fijo. Evita links rotos, pero obliga a pedir soporte para algo que el admin puede decidir solo.

### Pregunta de entrevista

¿Por qué validar el contraste en el servidor si la app ya no deja guardar un color claro?

Porque la app no es el único cliente de la API. Cualquiera con un token puede mandar el `PUT` con curl, y una versión vieja de la app que alguien tenga abierta en su celular no conoce la regla. El servidor es el único lugar por el que pasan todas las escrituras. La validación de la app sirve para que la persona vea el problema antes de presionar Guardar; la del servidor es la que garantiza la regla. Es el mismo motivo por el que el precio de una solicitud se recalcula en la API.

## 20. Roles de admin y equipo, leídos de la base en cada petición

10 de diciembre de 2026, Fase 14.

### Decisión

Cada persona de una pastelería tiene un rol: `OWNER` (el admin) o `STAFF` (el resto del equipo). Cuatro decisiones:

1. **Una columna `role` en `users`.** La migración V7 la agrega con un `CHECK` que solo acepta esos dos valores, y en Java es el enum `Role`, guardado como texto con `@Enumerated(EnumType.STRING)`. La misma migración nombra admin a la persona más antigua de cada pastelería, porque quien crea la cuenta llega primero.
2. **El rol se lee de la base, no del token.** `UserAuthenticationConverter` corre en cada petición con token: busca al usuario por el `sub` del JWT y le da la autoridad `ROLE_OWNER` o `ROLE_STAFF`. Si la persona ya no está en el equipo, responde 401.
3. **Solo el admin cambia precios, marca y equipo.** Esos endpoints llevan `@PreAuthorize("hasRole('OWNER')")` y responden 403 al resto. Pedidos, pagos, solicitudes, fotos y catálogo siguen abiertos a todo el equipo.
4. **El admin agrega a alguien con nombre y correo o teléfono.** Esa persona entra con el código de siempre. Si el contacto ya tiene cuenta, 409. Quitar a alguien es una baja suave (`removed_at`), y la pastelería nunca se queda sin admin: quitarle el rol o dar de baja a la última responde 409.

La app esconde lo que no le toca a cada quien: el equipo ve la lista de precios en solo lectura y no ve Personalizar. La pantalla Equipo la ven todos, pero los contactos solo le llegan al admin. Los pedidos y los pagos ya decían quién los registró, y lo siguen diciendo aunque esa persona ya no esté.

### Por qué

El JWT dura 30 días. Si el rol viajara dentro del token, un admin que le quita el rol a alguien tendría que esperar hasta un mes para que el cambio contara, y alguien dado de baja seguiría entrando con su token viejo. Leerlo de la base cuesta una consulta por petición, por llave primaria, que PostgreSQL resuelve en menos de un milisegundo. A cambio, un cambio de rol o una baja cuentan desde la siguiente petición. La prueba `elRolNuevoCuentaDesdeLaSiguientePeticion` lo comprueba con el mismo token antes y después del cambio.

`@PreAuthorize` deja la regla escrita junto al endpoint que protege. La otra forma, una lista de rutas en `SecurityConfig`, separa la regla del código y es fácil olvidar agregar una ruta nueva. La regla corre antes de entrar al método, así que con un 403 el código del servicio nunca se ejecuta.

La baja es suave porque los pedidos (`created_by`) y los pagos (`received_by`) apuntan a la persona con una llave foránea. Borrar la fila obligaría a borrar o reasignar esos registros, y el historial perdería quién cobró cada anticipo. Con `removed_at`, la persona desaparece del equipo y de la entrada, y su nombre se queda en lo que hizo. Si el admin la vuelve a agregar, regresa con su misma cuenta.

Para que nunca falte un admin, contar los admins y luego cambiar el rol no basta: dos admins podrían quitarse el rol uno al otro al mismo tiempo, cada uno vería que queda otro, y la pastelería se quedaría sin ninguno. Por eso cada cambio al equipo bloquea primero la fila de la pastelería con `SELECT ... FOR UPDATE` (`@Lock(PESSIMISTIC_WRITE)`). La segunda operación espera a que termine la primera y cuenta con el dato ya actualizado.

### Otras opciones

El rol dentro del JWT. Se ahorra la consulta, pero el cambio tarda lo que dure el token. Se arregla con tokens cortos y un token de refresco, que es más código y más casos de error para una app donde una petición de más no se nota.

Una tabla de permisos (`permissions`, `role_permissions`). Sirve cuando cada pastelería define sus propios roles. Con dos roles fijos es una tabla que nadie va a editar.

Borrar a la persona de verdad. Es más simple, pero rompe el historial de pedidos y pagos o obliga a dejar `created_by` en `NULL`.

Invitaciones con un link que la persona acepta. Es lo que hacen las apps grandes, pero necesita mandar correos o mensajes, y el proyecto todavía no manda ninguno. Con el código de siempre, el admin solo le avisa a la persona que ya puede entrar.

### Pregunta de entrevista

¿Qué diferencia hay entre 401 y 403, y en qué caso de este proyecto sale cada uno?

401 (Unauthorized) quiere decir que el servidor no sabe quién eres: no mandaste token, venció o la firma no es válida. Aquí también sale cuando el token está bien pero la persona ya no está en el equipo, porque para la API esa sesión ya no existe y la app debe mandarla a la pantalla de entrada. 403 (Forbidden) quiere decir que el servidor sí sabe quién eres, pero no te deja hacer eso: Luis, con su sesión válida, intenta cambiar la lista de precios. La app los trata distinto: con 401 cierra la sesión; con 403 muestra "Solo el admin de la pastelería puede hacer esto" y deja a la persona donde estaba.

## 21. El código para entrar se manda por correo con SMTP, y el teléfono deja de servir para entrar

10 de diciembre de 2026, Fase 15.

### Decisión

1. **Solo correo.** La migración V8 quita la columna `phone` de `users`, deja `email` como `NOT NULL` y cambia `login_codes.contact` por `email`. Antes de tocar nada revisa que nadie se quede sin correo; si alguien no tiene, se detiene con un error que lo dice. En Java, el record `EmailAddress` reemplaza a `Contact`.
2. **SMTP con Spring Mail, configurado en el `.env`.** `EmailCodeSender` usa `JavaMailSender`, que Spring arma con las líneas `spring.mail.*`. En desarrollo los correos llegan a Mailpit, que corre en Docker Compose y los muestra en http://localhost:8025. En producción, el plan es una cuenta de Gmail solo para la app, con contraseña de aplicación.
3. **El correo sale dentro de la misma petición.** Si el servidor de correo falla, la API responde 503 con "No pudimos mandar el correo. Intenta otra vez en un momento." y la transacción se deshace, así que el código no se guarda.
4. **El código va en el asunto** ("123456 es tu código para entrar"). El correo trae texto simple y HTML, dice a qué pastelería se entra y que el código vence en 10 minutos.

`LogCodeSender` se queda, pero solo se usa cuando `pedidos.mail.enabled` es `false`, que es el valor de las pruebas. `@ConditionalOnProperty` decide cuál de los dos crea Spring.

### Por qué

Mandar SMS o WhatsApp cuesta por mensaje, y el proyecto es de gasto cero. Mantener el teléfono sin poder mandarle nada dejaba una forma de entrar que no funcionaba fuera de desarrollo. Con un solo canal, el código, las pantallas y las pruebas tienen la mitad de casos.

SMTP es un estándar: Gmail, Brevo, Mailgun y Mailpit lo hablan. Cambiar de proveedor es cambiar cinco líneas del `.env`. Gmail con contraseña de aplicación es gratis y aguanta unos 500 correos al día, mucho más de lo que necesita una pastelería.

Mandar en la misma petición le da a la persona una respuesta honesta: si ve "Lo mandamos a ana@ejemplo.com", el correo salió. Como el envío es lo último dentro de la transacción, un fallo deshace el guardado y no queda un código pendiente que la haría esperar 30 segundos para pedir otro. El costo es que la petición tarda lo que tarde el servidor de correo (con Gmail, menos de un segundo). Para que un servidor colgado no deje la pantalla cargando, la conexión se corta a los 5 segundos.

### Otras opciones

Mandar el correo después de responder, con `@Async` o un evento `@TransactionalEventListener(AFTER_COMMIT)`. La respuesta sale más rápido, pero si el correo falla la persona nunca se entera: la app dice "Lo mandamos" y el correo no llega. Arreglarlo pide una cola con reintentos.

Un servicio con API HTTP propia (Resend, SendGrid). Tienen planes gratis, pero atan el código a su librería y piden verificar un dominio, y el proyecto todavía no tiene uno.

Guardar el teléfono solo como dato de contacto. Nadie lo usaba para otra cosa, y el WhatsApp de los clientes ya vive en los pedidos.

### Pregunta de entrevista

¿Qué pasa si el correo falla después de que la transacción ya hizo commit? ¿Cómo lo evitaste?

Si se mandara después del commit, el código quedaría guardado aunque el correo no saliera: la persona tendría que esperar 30 segundos para pedir otro y no sabría por qué no le llegó. Por eso `codeSender.send` es lo último dentro del método `@Transactional`. Si lanza `EmailNotSentException`, que es una `RuntimeException`, Spring deshace la transacción y `GlobalExceptionHandler` responde 503. Lo contrario, que el correo salga y la transacción falle después, no puede pasar porque ya no queda nada que hacer después de mandarlo. La prueba `siElCorreoNoSaleRespondeQueNoSePudoYNoGuardaElCodigo` apaga GreenMail, revisa el 503 y que no quedó código, y luego pide otro sin esperar.

## 22. CI con GitHub Actions: un workflow con dos trabajos

11 de diciembre de 2026, Fase 16.

### Decisión

`.github/workflows/ci.yml` corre en cada push a `main` y en cada pull request. Tiene dos trabajos que corren al mismo tiempo en máquinas Ubuntu de GitHub:

- **Backend:** instala Java 21 (Temurin) y corre `./mvnw -B verify`, que compila y corre todas las pruebas. Las de integración arrancan PostgreSQL y SeaweedFS con Testcontainers, en el Docker que ya trae la máquina.
- **Frontend:** instala Node con la versión de `frontend/.nvmrc` y corre `npm ci`, `npm run lint`, `npm test` y `npm run build`.

Otras cuatro decisiones pequeñas:

1. Las acciones se fijan por versión mayor (`actions/checkout@v7`) y solo se usan las oficiales de GitHub.
2. El workflow tiene permiso de solo lectura (`permissions: contents: read`).
3. Las dependencias de Maven y npm se guardan en caché.
4. Un push nuevo a la misma rama cancela la revisión anterior (`concurrency`).

### Por qué

Hasta ahora, revisar que nada se rompió dependía de acordarse de correr las pruebas y el build en la computadora. El CI lo hace en cada cambio, en una máquina limpia, sin el `.env` ni lo que haya quedado en `target/` o `node_modules`. Al preparar esta fase salió un ejemplo: la suma de pruebas daba 112 porque un reporte viejo de `ContactTest`, una clase que ya no existe, seguía en `target/`. En una máquina limpia eso no pasa.

Un solo workflow con dos trabajos es lo más simple de leer, y los dos corren en paralelo, así que el tiempo total es el del más lento. El repositorio es privado, así que cada corrida gasta de los $12 USD de cómputo que el plan Free incluye al mes. En Linux eso equivale a unos 2,000 minutos, y una corrida de este CI debería tardar de 3 a 5 (en la computadora, el backend tarda 1:17 con las dependencias ya descargadas), así que alcanzan para al menos 400 al mes. Si el repositorio se vuelve público para el portafolio, los minutos dejan de contar.

Fijar las acciones por versión mayor recibe los arreglos sin cambiar el archivo. Al usar solo acciones de la organización `actions`, que mantiene GitHub, el riesgo de que alguien cambie lo que corre es bajo.

### Otras opciones

Dos workflows con `paths:`, uno para `backend/` y otro para `frontend/`. Ahorran minutos, pero un cambio que toca las dos carpetas a la vez, como el de quitar el teléfono, necesita las dos revisiones de todos modos. Además, si una revisión se marca como obligatoria y en un PR no corre porque no tocó su carpeta, GitHub deja el PR esperándola.

Fijar cada acción por el SHA de su commit. Es lo que recomienda la guía de seguridad de GitHub, porque un tag se puede mover y un SHA no. Lo malo es que actualizarlas a mano es tedioso. Se vuelve buena idea si algún día se usan acciones de terceros, junto con Dependabot para que proponga las actualizaciones.

Jenkins o GitLab CI. Hacen lo mismo, pero el código ya vive en GitHub, y Actions no pide instalar ni pagar nada.

### Pregunta de entrevista

¿Por qué `npm ci` y no `npm install` en el CI?

`npm ci` instala exactamente las versiones de `package-lock.json`, borra `node_modules` antes de empezar y falla si el lock no coincide con `package.json`. `npm install` puede resolver versiones nuevas dentro de los rangos (`^5.3.1`) y reescribir el lock. En el CI se quiere probar exactamente lo que está en el repositorio, y que dos corridas del mismo commit den el mismo resultado.

## 23. Publicar en servicios gratis separados: Render, Neon, Backblaze B2, Brevo y Cloudflare Pages

11 de diciembre de 2026, Fase 17.

### Decisión

Cada pieza va en un servicio distinto con plan gratis y sin tarjeta:

| Pieza | Servicio | Límite gratis |
|---|---|---|
| API | Render, como contenedor Docker | 512 MB de RAM, 750 horas al mes, se duerme tras 15 minutos sin visitas |
| Base | Neon | 1 GB, 100 horas de cómputo al mes, se duerme tras 5 minutos |
| Fotos | Backblaze B2, cubeta privada | 10 GB |
| Correo | Brevo, por SMTP en el puerto 2525 | 300 correos al día |
| App | Cloudflare Pages | Visitas ilimitadas, 500 builds al mes |

En el código:

1. Un `Dockerfile` en dos etapas: compila con el JDK y corre con el JRE, con la JVM ajustada a 512 MB.
2. Un perfil `prod` con CORS solo para la app, conexión cifrada y un pool pequeño para Neon, la IP real del cliente detrás del proxy y el código solo por correo.
3. La limpieza de fotos corre también al arrancar la API.
4. La app muestra "Despertando el servidor" cuando una petición tarda más de 4 segundos.

No se agrega un servicio que visite la API para que no se duerma.

### Por qué

Ningún servicio gratis da todo junto. Separarlos deja usar el mejor plan gratis de cada uno, y como la API lee todo de variables de entorno, cambiar uno es cambiar variables y no código.

Render corre cualquier imagen Docker, así que la API se publica igual que se prueba en local. Probé la imagen con `--memory=512m --cpus=0.1`, los límites de Render: arrancó en 64 segundos y usó 258 MB.

La base de Render se borra a los 30 días, y Neon no. Neon también se duerme, pero despierta en menos de un segundo.

Render bloquea los puertos 465 y 587 en el plan gratis, que son los de Gmail. Brevo acepta el 2525. El código del correo no cambia, porque SMTP es el mismo protocolo en cualquier puerto.

La API dormida tarda alrededor de un minuto en responder la primera vez. Daniel decidió aceptar esa espera: una visita cada 14 minutos gastaría casi las 750 horas del mes y va contra la idea del plan gratis. A cambio, la app avisa que el servidor está despertando, sobre todo para el cliente que abre el link de pedidos.

`@Scheduled` solo corre si el proceso está vivo. A las 3:30 la API casi siempre está dormida, por eso la limpieza de fotos también escucha `ApplicationReadyEvent`.

### Otras opciones

Una máquina virtual gratis de Oracle Cloud con todo en Docker Compose. Nunca se duerme y Gmail funcionaría, pero pide tarjeta para verificar la cuenta, y mantenerla (actualizaciones, firewall, HTTPS, respaldos) es trabajo de operación, no de Java.

Servir la app desde Spring Boot, dentro del mismo jar. Evita CORS, pero la app también tardaría un minuto en abrir cuando la API duerme. En Cloudflare abre al instante y puede avisar.

Koyeb para la API. Las fuentes no coinciden sobre si sigue dando plan gratis a cuentas nuevas.

Cloudflare R2 para las fotos. No cobra por descargas, pero pide un método de pago para activarse.

### Pregunta de entrevista

¿Qué es CORS y por qué tu API lo necesita en producción pero no en desarrollo?

El navegador no deja que el JavaScript de una página lea respuestas de otro origen (esquema, dominio y puerto) a menos que ese servidor lo permita con headers `Access-Control-Allow-*`. Para peticiones con `Authorization` o JSON, primero manda una petición `OPTIONS` (el preflight) para preguntar. En desarrollo, Vite manda `/api` a la API desde el mismo origen de la app, así que no hay petición entre orígenes. En producción la app vive en `pages.dev` y la API en `onrender.com`. Por eso el perfil `prod` permite solo el dominio de la app. Probé que el preflight desde la app recibe 200 con los headers, y desde otro sitio, 403. CORS no protege a la API de curl ni de otros servidores, porque es una regla del navegador. Lo que evita es que otra página, abierta en el navegador de alguien, lea las respuestas de la API.

## 24. Quitar el pastel individual y el nivel de decoración, y la foto en el formulario de pedido

11 de diciembre de 2026, Fase 18.

### Decisión

La app deja de ofrecer el pastel individual y el nivel de decoración (sencilla, media o elaborada). Se quitan de todo el sistema: formularios, lista de precios, cotizador, catálogo, API y base. Los extras y el texto del diseño se quedan.

La migración `V9__remove_individual_and_decoration.sql`:

1. Borra las líneas de pedido de tipo individual. Si un pedido se queda sin productos, lo borra junto con la solicitud aceptada que lo creó.
2. Quita los individuales y la decoración del JSON de solicitudes y modelos del catálogo, y borra los que se quedan sin productos, salvo las solicitudes aceptadas.
3. Marca como sin usar las fotos de lo que borró. La limpieza de fotos borra esos archivos la siguiente vez que corre.
4. Quita las columnas de decoración de `orders`, `catalog_models` y `price_lists`, y la columna `individual` de `price_lists`.

En "Nuevo pedido" se puede agregar una foto de referencia. Como la foto se sube con el id del pedido, primero se crea el pedido y después se sube la foto. Si solo falla la foto, el pedido queda guardado y el aviso lo dice. Al editar, las fotos siguen manejándose desde el detalle del pedido.

También cambian dos textos: "Ver cómo se calcula" ahora es "Desglose" y "Falta cobrar" ahora es "Por cobrar".

### Por qué

Daniel decidió que ninguna de las dos opciones se iba a usar. Dejarlas en la base y en la API sería código y columnas que nadie lee, y cualquiera que leyera el proyecto tendría que entender algo que no existe en la app.

Las migraciones que ya corrieron no se editan, porque Flyway guarda un checksum de cada archivo y la API no arrancaría. Por eso el cambio va en una migración nueva.

En producción solo había pedidos de prueba, así que borrar los que solo tenían individuales no pierde nada real. La migración trae su propia prueba, `RemoveIndividualMigrationTest`, que lleva la base a V8, la llena con casos de cada tipo, corre V9 y revisa qué quedó.

La foto va después del pedido porque el endpoint de fotos ya existe y recibe el id del pedido. Mandar pedido y foto en una sola petición multipart sería más atómico, pero cambiaría el endpoint de crear pedido y la forma de probarlo.

### Otras opciones

Quitar las dos opciones solo de la pantalla y dejar que la API las siguiera aceptando. Era más rápido y no tocaba datos, pero dejaba columnas y validaciones sin uso.

Convertir los individuales en cupcakes en lugar de borrarlos. Cambiaría lo que el cliente pidió, y un pedido con datos inventados es peor que no tenerlo.

Subir la foto antes de crear el pedido, como hace el formulario público. Ahí sirve porque la solicitud guarda el id de la foto, pero los pedidos guardan sus fotos en `order_photos`, que pide el id del pedido.

### Pregunta de entrevista

¿Cómo cambias el esquema de una base que ya está en producción sin perder datos ni dejar la app caída?

Con una migración nueva, versionada, que corre sola al arrancar la API. Antes de escribirla, reviso qué datos toca: aquí, que solicitudes y modelos guardan productos en JSON, y que una solicitud aceptada necesita su pedido. El orden importa: primero se borran los datos que dependen de otros y al final las columnas. La pruebo con datos de cada caso en un PostgreSQL de verdad con Testcontainers, no en H2, porque usa funciones de JSON de PostgreSQL. Y la API y la app se publican juntas, porque la forma del JSON cambió: una app vieja mandaría `decoration` y una API vieja lo pediría.

## 25. Configuración inicial para el admin de una pastelería nueva

11 de diciembre de 2026, Fase 19.

### Decisión

La primera vez que el admin entra a una pastelería recién creada, la app le muestra unos pasos antes de "Pedidos de hoy":

1. Bienvenida, con "Empezar" y "Omitir configuración".
2. Tu pastelería: nombre, logo, color y link.
3. Tus precios, llenos con los de ejemplo y un aviso para cambiarlos.
4. Tu link para clientes, con botones para copiarlo, abrirlo y mandarlo por WhatsApp.
5. Listo, con un botón que lleva a "Pedidos de hoy".

Cada paso guarda por su cuenta y se puede saltar. Las personas del equipo no ven estos pasos.

Que la pastelería ya está configurada se guarda en la base. La migración `V10__add_shop_setup_completed.sql` agrega `shops.setup_completed_at`, una fecha que se queda vacía mientras falte la configuración, y la llena para las pastelerías que ya existían. `GET /api/shop` regresa `setupCompleted`, y `POST /api/shop/setup-complete` lo marca. Ese endpoint solo lo puede llamar el admin, y llamarlo dos veces no cambia la fecha.

Los formularios de marca y de precios, y la tarjeta del link, salieron de sus pantallas a componentes (`BrandForm`, `PricesForm`, `ShareLink`). Ajustes y la configuración inicial usan los mismos.

### Por qué

Una pastelería recién creada tiene el color por defecto, sin logo, y precios de ejemplo que no son los suyos. Si el admin no los cambia, el precio sugerido de cada pedido sale mal y el link para clientes se ve genérico. Llevarla por esos pasos al entrar es lo que hacen casi todas las apps de este tipo.

Guardarlo en la base y no en el navegador hace que la configuración se vea una sola vez por pastelería. Con `localStorage` volvería a salir en cada celular nuevo y al borrar los datos del navegador.

Una fecha en lugar de un `boolean` dice lo mismo y además cuándo pasó, sin costar más. Las pastelerías que ya existían se marcan en la misma migración, porque ya están en uso y la configuración les saldría de golpe.

El endpoint se puede repetir sin efecto porque la red puede fallar después de que la API guardó. Si la app reintenta, el resultado es el mismo.

Reusar los formularios evita tener dos versiones de las mismas reglas: si mañana cambia cómo se valida el color, cambia en los dos lugares.

### Otras opciones

Guardarlo en `localStorage`. No pedía migración ni endpoint, pero la configuración saldría otra vez en cada dispositivo.

Calcularlo de los datos: por ejemplo, "si la pastelería tiene el color por defecto y sin logo, falta configurarla". Falla con quien escoge a propósito el color por defecto y no sube logo, porque nunca dejaría de ver los pasos.

Un tutorial con globitos sobre las pantallas. Enseña a usar la app, pero no deja configurada la pastelería, y es más difícil de mantener cuando las pantallas cambian.

Incluir el catálogo en los pasos. Subir fotos lleva tiempo y haría la configuración larga; se queda en Ajustes.

### Pregunta de entrevista

¿Por qué tu endpoint para terminar la configuración es idempotente y por qué importa?

Porque una petición puede llegar a la API, guardarse, y perderse la respuesta en el camino. La app no sabe si se guardó y lo intenta otra vez. Si la segunda llamada cambiara algo, por ejemplo la fecha, el resultado dependería de cuántas veces se reintentó. Aquí `completeSetup` solo llena la fecha si está vacía, así que una o diez llamadas dejan la base igual. La prueba de integración llama dos veces al endpoint y revisa que la fecha sea la de la primera.

## 26. Servidor MCP para que un asistente de IA use los pedidos

12 de diciembre de 2026, Fase 21.

### Decisión

La API publica un servidor MCP (Model Context Protocol) en `/mcp`. Con él, Claude o cualquier cliente compatible con MCP puede usar seis herramientas sobre los pedidos de una pastelería:

| Herramienta | Qué hace |
|---|---|
| `list_orders` | Los pedidos con entrega entre dos fechas |
| `search_orders` | Busca por nombre del cliente o parte de su teléfono |
| `pending_payments` | Lo que falta cobrar, pedido por pedido y en total |
| `pending_requests` | Las solicitudes del link público que nadie ha revisado |
| `quote_order` | El precio sugerido con la lista de precios de la pastelería |
| `create_order` | Crea un pedido con las mismas validaciones que la app |

Solo `create_order` escribe, y lo declara en sus anotaciones (`readOnlyHint = false`). Las otras cinco se marcan como de solo lectura.

Se usa el starter de Spring AI (`spring-ai-starter-mcp-server-webmvc`, versión 2.1.0) con el protocolo `STATELESS`. Las herramientas son métodos con `@McpTool` en `mcp/BakeryTools`, que llaman a los mismos servicios que los controladores.

Para entrar se usa una llave de conexión. El admin la crea en Ajustes, "Conectar con IA", y la pega en su cliente de IA, que la manda como `Authorization: Bearer pa_...`. La API guarda el SHA-256 de la llave (tabla `connection_keys`, migración V11), nunca la llave. Cada persona tiene a lo más una; crear otra reemplaza la anterior, y borrarla corta el acceso.

`/mcp` tiene su propia cadena de Spring Security (`@Order(1)`), con un filtro que busca la llave en la base y deja a la persona dueña de la llave en el `SecurityContext`. A partir de ahí, `CurrentUserProvider` funciona igual que con el JWT, así que cada llave solo ve su pastelería.

### Por qué

El proyecto se llama "pedidos automáticos" y le faltaba IA. Un servidor MCP la agrega sin costo para la pastelería ni para el proyecto: el modelo lo pone el cliente que se conecta, con la cuenta de IA del admin. Un chat propio con la API de Anthropic cobraría cada mensaje a quien tiene la llave de la API.

MCP es un estándar abierto. El mismo servidor sirve para Claude, Claude Desktop y otros clientes, sin escribir una integración para cada uno.

Las herramientas llaman a los servicios y no a los repositorios. Así valen las mismas reglas que en la app: validaciones, roles, transacciones y el filtro por pastelería. El servidor MCP es otra puerta a la misma lógica, como un controlador.

`STATELESS` porque Render duerme la API y la reinicia. Una sesión MCP guardada en memoria se perdería en cada reinicio, y el cliente tendría que volver a empezar. Sin estado, cada petición se atiende sola.

Las herramientas no regresan los DTOs de la app. Regresan resúmenes con la cuenta ya hecha (cuánto falta pagar), la hora en la zona de la pastelería y los productos en una línea de texto. Un modelo se equivoca menos si no tiene que sumar pagos ni convertir zonas horarias.

Los productos se piden como dos listas, `cakes` y `cupcakes`, en lugar de una lista con el campo `kind`. El esquema JSON que ve el modelo queda sin campos que dependen de otro.

La llave usa SHA-256 y no BCrypt. BCrypt es lento a propósito para proteger secretos que se pueden adivinar, como un código de 6 dígitos. La llave son 32 bytes al azar: nadie la adivina, y un hash sin sal deja buscarla con un índice en cada petición.

### Otras opciones

OAuth 2.1, en el que se basa la parte de autorización de la especificación de MCP. El admin entraría con su correo desde Claude, sin copiar ninguna llave. Pide montar un servidor de autorización completo (registro de clientes, códigos, tokens que se renuevan), y daba para una fase entera. claude.ai acepta servidores con llave en los encabezados, así que se deja como mejora.

Usar el JWT de la app como llave. Vence a los 30 días y el admin tendría que pegar uno nuevo en Claude cada mes. Además no se puede cortar el acceso del asistente sin cerrar la sesión de la app.

El SDK oficial de MCP para Java sin Spring AI. Funciona, pero hay que registrar cada herramienta y escribir su esquema JSON a mano. Spring AI los saca de los métodos y sus parámetros.

Un servidor MCP local (stdio) que corre en la computadora del admin. No sirve en claude.ai ni en el celular, y ella tendría que instalar Java.

El protocolo `STREAMABLE` con sesión. Permite que el servidor mande avisos al cliente, que estas herramientas no necesitan.

### Pregunta de entrevista

¿Cómo te aseguras de que un asistente de IA conectado a tu API no vea los datos de otra pastelería?

El asistente no elige de qué pastelería lee. Las herramientas no reciben el id de la pastelería como parámetro: lo saca `CurrentUserProvider` de la llave que llegó en el header, igual que con el JWT en la app. Los servicios y los repositorios ya filtran todo por ese id. La prueba `McpServerIntegrationTest` conecta un cliente MCP real con la llave de Ana y otro con la de Bruno, crea un pedido con cada uno y revisa que cada uno solo vea el suyo.

## 27. Borrar la pastelería

12 de diciembre de 2026, Fase 22.

### Decisión

Al final de Ajustes, solo para el admin, hay una tarjeta "Borrar pastelería" con un botón rojo. Al tocarlo, el navegador pide confirmarlo con `window.confirm`, igual que al borrar un modelo del catálogo. Si la persona acepta, la app llama a `DELETE /api/shop` y, al terminar, regresa a la pantalla de entrada con el aviso "Borramos tu pastelería con todos sus datos."

El borrado es real, no una baja suave. `ShopDeletionService` borra con SQL directo (`JdbcTemplate`), tabla por tabla y en una sola transacción: solicitudes, catálogo, pedidos (con sus productos, pisos, extras, pagos y fotos por `ON DELETE CASCADE`), fotos, lista de precios, códigos de entrada pendientes, personas (con sus llaves de conexión por cascada) y al final la pastelería. Los archivos de las fotos se borran del almacenamiento hasta que la transacción se confirma, con el mismo aviso `PhotoFileEvents.Discarded` que ya usaba `PhotoService`.

En modo muestra solo hay una pastelería, así que borrarla limpia todo lo que la muestra guardó en el navegador (localStorage e IndexedDB) y la muestra vuelve a empezar con sus datos de ejemplo.

### Por qué

Quien prueba la demo desde el portafolio crea una pastelería con su correo y luego no tenía forma de borrarla. Además, la ley mexicana de datos personales da derecho a pedir que se borren tus datos (la cancelación de los derechos ARCO). Sin este botón, habría que hacerlo a mano en la base.

Borrado real porque ya nadie de la pastelería sigue. La baja suave de una persona del equipo existe para que su nombre se quede en los pedidos y pagos que hizo; aquí esos pedidos también se van, así que no hay historial que cuidar. Y los datos de los clientes de la pastelería (nombres y teléfonos) no tienen por qué quedarse.

SQL directo porque con JPA habría que cargar cada pedido con sus productos y fotos solo para borrarlo, y cuidar el orden en que Hibernate manda cada `DELETE`. Con SQL, cada tabla se vacía con una sentencia y el orden queda escrito en el código, de la tabla que apunta a la tabla apuntada.

Solo una confirmación, sin escribir el nombre de la pastelería. Cada persona tiene una sola pastelería, así que no hay riesgo de borrar la equivocada, y el botón está al final de Ajustes, separado de lo demás.

### Otras opciones

Pedir que se escriba el nombre de la pastelería antes de borrar, como GitHub al borrar un repositorio. Protege mejor contra un toque por error, pero aquí agregaba un paso sin evitar un error real.

Pedir un código nuevo por correo antes de borrar. Protege si alguien deja la sesión abierta en un celular prestado. Se puede agregar después reutilizando el flujo de los códigos de entrada.

Borrado suave de la pastelería (una columna `deleted_at`) con un plazo para arrepentirse antes de borrar de verdad. Necesita un trabajo programado que borre al vencer el plazo, y mientras tanto los datos se quedan.

`ON DELETE CASCADE` en todas las llaves foráneas hacia `shops`, para que un solo `DELETE FROM shops` se llevara todo. Habría que cambiar varias migraciones con una nueva, y un `DELETE` mal puesto en otra parte del código podría llevarse más de lo esperado.

### Pregunta de entrevista

Si el borrado de las filas sale bien pero falla el borrado de un archivo en S3, ¿qué pasa?

La base y el almacenamiento son dos sistemas, y una transacción de PostgreSQL no puede deshacer un archivo de S3. Por eso los archivos se borran después del commit, con `@TransactionalEventListener(phase = AFTER_COMMIT)`. Si la base falla, se deshace todo y las fotos siguen completas. Si la base se confirma y falla S3, queda un archivo sin fila: ocupa espacio pero nadie lo puede ver, y se anota en el log. Ese es el lado seguro: nunca queda una fila apuntando a un archivo que ya no existe.

## 28. Rediseño del flujo: menos pantallas y productos con opciones

13 de diciembre de 2026, bocetos del rediseño.

### Decisión

Antes de agregar las estadísticas se rehízo el flujo de lo que ya existía. Los bocetos de 27 pantallas de celular cambian la app así:

- Hoy y Búsqueda se juntan en Pedidos, con las pestañas Hoy, Próximos y Por cobrar. La barra de abajo queda en Pedidos, Calendario, Solicitudes y Ajustes.
- Lista de precios, Catálogo y Modelo se juntan en Productos. Cada producto tiene grupos de opciones, y cada grupo dice si es obligatorio, si se elige una o varias opciones y si define el precio o suma al precio.
- El catálogo vive dentro de cada producto. Un modelo guarda sus fotos y las opciones que lleva, y su precio se calcula con esas opciones.
- Las solicitudes se vuelven pedido con el mismo formulario de pedido, ya lleno, en lugar de tener su propio formulario.
- El link para clientes usa los mismos productos. El cliente elige un modelo, ve cómo es y puede editarlo. Arriba tiene un botón para escribirle a la pastelería por WhatsApp.
- Ajustes suma "Tu link": recibir solicitudes sí o no, WhatsApp, horario, días de anticipación, dirección y costo del envío.
- La configuración inicial pregunta qué vende la pastelería y crea esos productos con precios de ejemplo.
- Los textos de ayuda se pueden cerrar.
- No hay estado "Listo" entre Por entregar y Entregado.
- El pedido no guarda la forma de pago.

### Por qué

La app nació para una pastelería que solo vendía pasteles y cupcakes. Por eso los precios estaban fijos en el código: tanto por persona y tanto por pieza. Con productos y opciones definidos por cada pastelería, la misma app sirve para una que vende galletas, pays o mesas de postres.

Juntar pantallas quita pasos. Antes, para cambiar un precio y ver cómo se veía en el catálogo, había que entrar a dos pantallas distintas de Ajustes. Ahora todo lo de un producto está en un solo lugar.

Las solicitudes usan el mismo formulario porque al aceptar una hay que hacer lo mismo que al crear un pedido: revisar el precio y anotar el anticipo. Un segundo formulario se habría separado del primero con el tiempo.

El estado "Listo" se descartó porque la pastelería no lo necesita: lo que importa es si ya se entregó. La forma de pago tampoco se guarda, porque un mismo pedido se paga de varias formas (el anticipo por transferencia y el resto en efectivo). Preguntarla en cada pago era un paso extra para un dato que nadie consulta.

Las ayudas se cierran porque quien usa la app a diario ya sabe para qué sirve cada pantalla, y un letrero fijo se vuelve ruido.

### Otras opciones

Rediseñar solo lo visual y conservar las pantallas. Era más rápido, pero los problemas de flujo de la crítica de diseño, como la búsqueda separada o los precios y el catálogo en pantallas distintas, se habrían quedado.

Un catálogo general, aparte de los productos. Es más simple de programar, pero el cliente tendría que buscar entre todos los modelos y la pastelería tendría que repetir las opciones en cada uno.

Precio guardado en cada modelo. Es más fácil de entender, pero cada vez que sube un precio habría que actualizar el catálogo a mano.

Un límite de pedidos por día que bloquee el link. Se dejó para después: por ahora el detalle de la solicitud solo avisa cuántas entregas hay ese día.

### Pregunta de entrevista

¿Por qué el precio de un modelo del catálogo se calcula en lugar de guardarse?

Porque si se guarda, hay dos fuentes del mismo dato: el precio de las opciones y el precio del modelo. Cuando la pastelería sube el precio del tamaño mediano, los modelos medianos quedarían con el precio viejo hasta que alguien los edite. Calculado, el modelo solo guarda qué opciones lleva, y el precio siempre sale de la lista actual. El precio que sí se guarda es el del pedido, porque ese es un acuerdo con el cliente y no debe cambiar cuando cambian los precios.

## 29. Paletas de colores en lugar de un color libre

14 de diciembre de 2026, primera pieza del rediseño en código.

### Decisión

Cada pastelería escoge una de cuatro paletas: Fresa con crema, Pistache, Mora y Caramelo. Antes escogía cualquier color principal y la app sacaba los demás tonos con `color-mix`.

- La API guarda solo el nombre de la paleta, en la columna `palette` de `shops`, con un enum de Java (`Palette`) y una restricción `CHECK`. En el JSON va en minúsculas (`"fresa"`), como los demás enums.
- La migración V12 pasa cada color guardado a la paleta de su mismo tono y borra la columna `primary_color`. El verde azulado de antes era el valor por defecto, así que quien lo tiene casi seguro nunca escogió uno: recibe Fresa, el nuevo valor por defecto.
- Los colores de cada paleta viven en el frontend, en `config/palettes.ts`. `applyBrand` pone cada uno en su variable CSS (`--color-canvas`, `--color-primary`...).
- Los colores de los estados de pago son iguales en las cuatro paletas.
- Junto con las paletas llegan Fraunces para los títulos, esquinas más redondas y el ícono nuevo de la app: el pastel de Phosphor Icons (licencia MIT, en `public/LICENCIAS.txt`).

### Por qué

Con un color libre, la API tenía que revisar el contraste con texto blanco y rechazar los colores claros, y aun así solo cuidaba un par de colores: el fondo, los bordes y los textos secundarios eran grises para todas. Una paleta define todos los colores de la app y se mide una sola vez, al diseñarla. `palettes.test.ts` revisa cada par de texto y fondo de las cuatro con la fórmula de WCAG, así que una paleta que no pase AA no llega a la app.

Se hizo de una vez como campo de la API, y no como un dato guardado solo en el navegador, porque el link público también se pinta con la marca: el cliente que abre el link no tiene el `localStorage` de la pastelería.

Los colores viven en el frontend porque son diseño, no datos. Si la API guardara los dieciocho colores de cada pastelería, cambiar un tono de Mora significaría una migración que toque todas las filas.

Los estados de pago no cambian entre paletas porque verde, ámbar y rojo ya significan "pagado", "anticipo" y "falta". Un rojo distinto en cada paleta haría más difícil reconocerlos y no aporta nada.

### Otras opciones

Guardar la paleta solo en el navegador y dejar la API para después. Era más rápido, pero el link público no la vería, y después habría que hacer la misma migración con más datos.

Conservar el color libre y sumar las paletas como sugerencias. Le da más libertad a la pastelería, pero regresa el problema del contraste y obliga a calcular los demás tonos.

Guardar los colores completos en la base, para que cada pastelería ajuste su paleta. Se descartó por lo mismo que arriba: más datos que mantener y otra vez revisar el contraste en el servidor.

Mandar a todos a Fresa sin ver su color anterior. La migración es más corta, pero quien escogió un verde amanecería con una app rosa. Pasar cada color a la paleta de su tono respeta lo que eligió.

### Pregunta de entrevista

Durante el despliegue, por unos minutos puede haber una API nueva con un frontend viejo en algún celular. ¿Qué pasa y cómo lo manejarías?

El frontend viejo manda `primaryColor` al guardar la marca y la API nueva lo rechaza con un 400 ("Escoge una paleta."), así que nada se guarda mal. Al leer, el frontend viejo no encuentra `primaryColor` y se queda con el color por defecto hasta que el service worker trae la versión nueva. Para una app de un solo equipo es aceptable. Con muchos usuarios se haría en dos despliegues: primero una API que acepta y regresa los dos campos, y cuando todos los clientes ya usan `palette`, una segunda migración que borra la columna vieja.

## 30. Productos con grupos de opciones en la API

15 de diciembre de 2026, fase 24, en la rama `productos`.

### Decisión

La lista de precios fija (pastel por persona, cupcake por pieza, sabores, rellenos y extras) se reemplaza por productos que define cada pastelería, como se planeó en la decisión 28.

- Tres tablas nuevas: `products`, `option_groups` y `product_options`. Un producto tiene un precio base y grupos en orden. Cada grupo dice si es obligatorio, si se escogen varias opciones y si define el precio. Solo un grupo por producto puede definir el precio, y tiene que ser obligatorio y de una sola opción.
- El precio de una pieza es el de la opción del grupo que define el precio (como el tamaño) o, si no hay ese grupo, el precio base. Las opciones de los demás grupos se suman. Esa regla vive en una sola clase, `LinePricing`, que usan los pedidos, las solicitudes, el catálogo y el servidor MCP.
- Los productos de un pedido pasan a ser renglones (`order_lines`), con las opciones escogidas en `order_line_options`. Cada renglón guarda una copia del nombre del producto, de cada opción y de sus precios, además del id del producto.
- Al editar un pedido, un renglón que no cambió viaja solo con su id (`keepLineId`) y se queda con los precios de cuando se hizo. Un renglón nuevo o cambiado se arma con los precios de hoy.
- Las solicitudes guardan sus renglones con la misma forma, dentro de su columna JSON. El envío a domicilio pasa a ser un dato de la pastelería (`shops.delivery_fee`).
- Un modelo del catálogo apunta a un producto y guarda los ids de las opciones que lleva. Puede dejar grupos sin escoger, como el tamaño, para que el cliente lo elija.
- La migración V13 convierte los datos que ya existían en lugar de borrarlos. Cada pastelería recibe "Pastel redondo", "Pastel de plancha" y "Cupcakes" con sus precios guardados; el pastel por persona se vuelve tamaños fijos de 10 a 50 personas. Los pedidos y solicitudes viejos quedan como renglones con su copia y sin precio por pieza, porque antes solo se guardaba el total.
- Una pastelería nueva empieza con esos mismos tres productos y precios de ejemplo.
- El servidor MCP suma `list_products`, y `quote_order` y `create_order` reciben los productos y opciones por nombre.

### Por qué

Con precios fijos en el código, la app solo servía para pasteles y cupcakes. Con productos y grupos, la misma API sirve para galletas, pays o mesas de postres sin cambiar código.

La copia en cada renglón existe porque el pedido es un acuerdo con el cliente. Si la pastelería renombra el producto, borra una opción o sube un precio, el pedido de la semana pasada tiene que seguir diciendo lo que se acordó. El id del producto se guarda además de la copia para las estadísticas y para volver a abrir el producto al editar. Si el producto se borra, la base pone ese id en null (`ON DELETE SET NULL`) y la copia se queda.

Las opciones van en tablas propias, y no en una columna JSON, porque tienen id: los modelos del catálogo y los renglones las apuntan, y al editar un producto la opción que se queda conserva su id. Por eso el formulario de productos manda los ids de los grupos y opciones que ya existían, y el servidor revisa que sean de ese mismo producto.

La regla de "un solo grupo define el precio" se revisa en Java. En PostgreSQL, un índice único parcial no se puede diferir, así que al pasar el precio de un grupo a otro fallaría a la mitad de la transacción. Se podría con una restricción `EXCLUDE` diferible, pero casi nadie la conoce y su error no le diría nada a la pastelería. En Java el mensaje sale en español antes de tocar la base.

Se migró en lugar de empezar de cero porque la app ya está publicada. Lo que no tiene equivalente se perdió a propósito y queda escrito en la migración: el recargo por porción de algunos sabores en los pasteles (dependía del tamaño) y el cobro por piso extra.

### Otras opciones

Guardar los renglones solo con el id del producto y calcular el precio al leer. Es menos espacio, pero un cambio de precio cambiaría los pedidos viejos.

Guardar todo el producto como JSON en cada pastelería. Es una sola columna, pero las opciones no tendrían id propio y el catálogo tendría que apuntarlas por nombre, que se rompe al renombrar.

Una tabla de herencia para cada tipo de producto, como antes con `CakeItem` y `CupcakeItem`. Cada tipo nuevo pediría una clase, una migración y un cambio en el frontend.

Borrar los datos y empezar con productos vacíos. Más simple, pero las pastelerías que ya usan la app perderían sus pedidos.

### Pregunta de entrevista

Un cliente pidió hace un mes un pastel de 20 personas a $900. Hoy la pastelería subió ese tamaño a $1,000 y abre el pedido para cambiar la hora de entrega. ¿Qué precio debe quedar en el renglón y cómo lo garantizas?

Debe quedar $900. Al abrir el pedido, la app manda ese renglón con `keepLineId` y sin producto ni opciones. `OrderService` busca el renglón dentro del mismo pedido y lo conserva tal cual, con su copia del nombre y de los precios. Solo los renglones nuevos o cambiados pasan por `LinePricing` con los precios actuales. Además, el servidor revisa que el renglón sea de ese pedido, para que nadie copie un renglón de otro pedido con precios viejos.

## 31. La pantalla de Productos y su convivencia con la lista de precios

16 de diciembre de 2026, fase 25, en la rama `productos`.

### Decisión

Ajustes tiene una sola entrada, Productos, en lugar de "Lista de precios" y "Catálogo". Cada producto se abre en su propia pantalla, con su foto, sus datos, su precio, sus grupos de opciones y, abajo, su catálogo de fotos.

- Un grupo de opciones se edita dentro del borrador del producto. El editor se abre en la misma pantalla con `?grupo=<clave>` y su botón dice "Listo": regresa el grupo al borrador, pero nada se guarda hasta "Guardar cambios". Así se manda el producto completo en un solo `PUT`, como lo espera la API.
- Mientras el producto tenga cambios sin guardar, su catálogo queda bloqueado con un aviso. Un modelo apunta a ids de opciones, y un grupo nuevo no tiene id hasta que el producto se guarda.
- Un modelo del catálogo tiene una sola foto y escoge opciones del producto con botones por grupo. El precio de abajo dice "Desde" cuando el modelo deja el tamaño para el cliente.
- Las ayudas de la pantalla se cierran con una equis y vuelven con un botón de info en el encabezado. Que están cerradas se recuerda en el navegador (`useHelp`).
- Quien no es admin ve el producto sin poder cambiarlo, pero sí puede agregar fotos al catálogo, igual que en la API.
- La lista de precios vieja sigue en el código, sin entrada en Ajustes, hasta la fase 26. La usan el formulario de pedidos, el formulario del link y la configuración inicial en modo muestra. En el link, los modelos ya muestran su precio y sus opciones como texto, y "Quiero uno así" abre el formulario vacío con la referencia al modelo.
- El frontend ya no usa "mover producto": la lista se ordena por categoría y no tiene botones para subir o bajar. El endpoint sigue en la API.

### Por qué

Separar precios y catálogo obligaba a la pastelería a ir y venir entre dos pantallas para algo que piensa junto: "mis pasteles, cuánto cuestan y cómo se ven". Con todo dentro del producto, el catálogo siempre sabe de qué producto es cada foto.

Guardar el grupo por separado habría necesitado endpoints para cada grupo y un producto a medias en la base mientras se edita. Con el borrador, el producto pasa de un estado válido a otro en una sola llamada, y el servidor revisa las reglas (un solo grupo define el precio) sobre el producto completo.

El grupo va en la dirección (`?grupo=`) para que el botón de atrás del celular cierre el editor sin perder el producto. La pantalla del producto usa como `key` solo el id, así que abrir y cerrar el grupo no reinicia el borrador.

Las pantallas viejas no se borraron de una vez porque el formulario de pedidos todavía cotiza con la lista de precios. Cambiar todo en una sola fase dejaba la rama sin poder tomar pedidos varios días.

### Otras opciones

Guardar cada grupo en cuanto se cierra su editor. Es lo que esperaría alguien acostumbrado a formularios cortos, pero cada guardado sería un `PUT` del producto entero y un error a la mitad dejaría cambios guardados y otros no.

Abrir el editor del grupo en una hoja que sube desde abajo. En el celular, el botón de atrás cerraría la pantalla del producto y se perdería el borrador.

Varias fotos por modelo. Se dejó para después porque necesita un cambio en la API y en el link.

### Pregunta de entrevista

La dueña agrega un grupo "Cobertura" a un producto y, antes de guardar, quiere agregar al catálogo un modelo con cobertura de fondant. ¿Por qué la app no la deja y qué tendría que cambiar para permitirlo?

El grupo nuevo solo existe en el borrador, sin id. Un modelo guarda los ids de sus opciones, así que no hay nada que apuntar hasta que el servidor guarde el producto y regrese los ids. Para permitirlo habría que guardar el producto en automático al abrir el catálogo, o dejar que el modelo apunte a ids temporales y traducirlos al guardar todo junto. Las dos opciones complican el flujo; pedir que se guarde primero es más claro.

## 32. Los pedidos con renglones de productos

15 de diciembre de 2026, fase 26, en la rama `productos`.

### Decisión

Un pedido y una solicitud ya no guardan pasteles, cupcakes y extras. Guardan renglones, igual que la API: cada uno con su producto, la cantidad, las opciones escogidas y una copia del nombre y de los precios de ese momento (`OrderLine`). Los extras pasaron a ser un grupo de opciones del producto.

- El formulario de pedido cambia entre tres vistas dentro de la misma pantalla: el pedido, "Agregar producto" (búsqueda y filtro por categoría) y "Personalizar producto" (opciones por grupo, cantidad y "Agregar al pedido · $X"). Cada renglón se ve como tarjeta con "Editar" y "Quitar".
- El precio sugerido es la suma de los renglones más el envío si es a domicilio. El precio total se sigue pudiendo escribir a mano.
- Al editar un pedido, un renglón que nadie tocó viaja solo como `{ keepLineId }` y conserva sus precios. Abrirlo y guardarlo sin cambios tampoco lo cambia. Uno editado se manda completo y toma los precios de hoy.
- Al aceptar una solicitud, sus renglones pasan al pedido nuevo armados con los precios de hoy. Si un producto ya se borró, el renglón queda marcado y hay que quitarlo antes de guardar.
- El envío se cambia en Ajustes, dentro de la tarjeta del link. Solo la dueña lo edita; el equipo lo ve.
- El link público usa las mismas vistas para escoger productos. Si el cliente viene de un modelo, el pedido empieza con su renglón; si el modelo deja el tamaño libre, el renglón dice "Falta escoger tamaño" y el precio aproximado dice "Por definir" hasta que lo escoja.
- En modo muestra, `mock/linePricing.ts` arma los renglones con las mismas reglas y los mismos mensajes que `LinePricing` en la API. Los datos de ejemplo se guardan con claves nuevas (`orders.v2`, `requests.v2`) y se arman con los productos guardados.
- Se borraron `OrderFields`, `productDraft` y `quote`, que armaban pasteles con la lista de precios. `pricesService` sigue porque la configuración inicial todavía lo usa; se va en la fase 27.

### Por qué

La copia del precio en cada renglón es lo que permite que la dueña suba sus precios sin cambiar lo que ya cobró. Para que eso funcione al editar, el frontend tiene que decirle al servidor cuáles renglones no cambiaron. Si mandara todo otra vez, el servidor volvería a calcular cada renglón con los precios nuevos y un pedido de hace un mes cambiaría de precio solo por corregir la dirección.

Las vistas viven dentro del formulario, sin cambiar la dirección, porque el borrador del pedido está en el estado del componente. Es lo mismo que ya hacía el link público con su catálogo.

En el link, mostrar $80 para un pastel sin tamaño era peor que no mostrar nada: el cliente leía que el pastel costaba lo que cuesta el topper.

### Otras opciones

Mandar siempre los renglones completos y que el servidor compare si cambiaron. Funciona mientras los precios no cambien; en cuanto cambian, el servidor no tiene cómo saber si la persona quiso el precio nuevo o solo estaba revisando.

Hojas que suben desde abajo en lugar de vistas completas. Se ven como en los diseños, pero en el celular el botón de atrás cerraría el formulario entero y se perdería lo escrito.

Calcular el precio sugerido en el servidor con un endpoint de cotización. Sería una sola fuente de verdad, pero cada toque en una opción costaría una llamada. El frontend usa la misma regla (`choose`) que tiene sus pruebas, y el servidor recalcula al guardar.

### Pregunta de entrevista

Un pedido de hace un mes tiene un pastel de 20 personas a $900. Hoy el tamaño cuesta $1,000. La dueña abre el pedido solo para cambiar la hora y guarda. ¿Qué precio queda en el renglón y cómo lo sabe el servidor?

Queda en $900. El formulario manda ese renglón como `{ keepLineId }` porque nadie cambió su producto, cantidad ni opciones, y el servidor copia el renglón guardado tal cual. Si la dueña hubiera cambiado el relleno, el renglón viajaría completo y el servidor lo armaría con los $1,000 de hoy. El servidor además revisa que el id sea de ese mismo pedido y que no venga repetido.

## 33. El link en pasos y los productos de la configuración inicial

15 de diciembre de 2026, fase 27, en la rama `productos`.

### Decisión

El link para clientes ya no es un formulario largo. Va en cuatro vistas, dentro de la misma pantalla:

- Tienda: el nombre y el logo de la pastelería y sus productos visibles, con foto, "Desde $450" y cuántos modelos tiene. Si el cliente ya escogió algo, abajo aparece "Ver mi pedido" con el total.
- Producto: los modelos del catálogo de ese producto y una tarjeta "Mi propio diseño". Al tocar un modelo se ve qué lleva; "Cambiar opciones" abre los grupos, y "Deshacer" regresa a como era el modelo. Si el modelo deja algo obligatorio sin escoger, como el tamaño, las opciones ya salen abiertas.
- Fecha y datos: los productos escogidos (con "Editar", "Quitar" y "Agregar otro producto"), "¿Algo más?" con la idea y la foto de referencia, la fecha y la entrega, y el nombre y el WhatsApp. Abajo, el total estimado con el desglose del envío y "No pagas nada todavía".
- Enviado: qué pidió, cuándo, cómo lo recibe y el total, con "Pedir algo más", que guarda su nombre y su WhatsApp para la siguiente.

Una solicitud puede llevar varios productos. Como la solicitud guarda un solo `modelId`, se queda el del primer producto que salió del catálogo, y los demás se anotan en el diseño ("Pastel redondo como el modelo Flores").

El paso 2 de la configuración inicial pasó de "Tus precios" a "¿Qué vendes?": seis plantillas para marcar (pasteles, cupcakes, galletas, pays, gelatinas y mesa de postres), con opciones y precios inventados. Arranca con lo que la cuenta ya tiene marcado. Al seguir, crea lo que se marcó y no existe y borra los productos de plantilla que se desmarcaron, con los endpoints de productos que ya había. Las plantillas viven en `services/productTemplates.ts`.

Con esto se borró lo que quedaba de la lista de precios: `pricesService`, `PricesProvider`, `usePrices`, `PricesForm`, `types/prices` y `mock/priceList`.

### Por qué

En el celular, un formulario con productos, diseño, fecha y datos en una sola página obligaba a bajar mucho antes de entender qué se estaba pidiendo. Con la tienda primero, el cliente ve lo que vende la pastelería antes de que le pidan nada.

Varios productos por solicitud, porque es lo normal en una fiesta (un pastel y cupcakes) y la API ya aceptaba varios renglones. Con un producto por solicitud, la pastelería recibiría dos solicitudes que luego tendría que juntar a mano.

Las plantillas en el frontend, porque no tocan la API ni sus pruebas. Quien salta el paso se queda con los productos que la API crea al abrir la cuenta y puede tomar pedidos el mismo día.

Las plantillas solo tocan productos con el nombre de una plantilla. Si la dueña ya agregó "Brownies" por su cuenta, el paso no lo borra aunque no esté en la lista.

### Otras opciones

Un solo producto por solicitud, como en el diseño. Más simple, pero parte un pedido de fiesta en dos.

Que la API deje de crear productos al registrarse y exponga las plantillas con un endpoint. Es más limpio a la larga, porque las plantillas quedan en un solo lugar, pero cambia el backend y deja sin productos a quien salta el paso.

Guardar varios modelos en la solicitud (`modelIds`). Es lo correcto si los clientes empiezan a pedir varios modelos seguido; por ahora cambiaría la tabla, el DTO y la pantalla de la solicitud por un caso raro.

### Pregunta de entrevista

En el paso "¿Qué vendes?", la dueña desmarca Cupcakes y marca Pays. La primera llamada (borrar los cupcakes) funciona y la segunda (crear el pay) falla por la red. ¿En qué estado queda la pastelería y qué ve ella?

Queda sin cupcakes y sin pay, porque cada producto es una llamada aparte y no hay una transacción que las junte. La pantalla muestra el error, recarga la lista de productos y deja las marcas como estaban. Al volver a intentar, el plan se calcula otra vez contra la lista nueva: los cupcakes ya no existen, así que solo falta crear el pay.

## 34. Las estadísticas del Resumen se calculan en el servidor

15 de diciembre de 2026, fase 28.

### Decisión

`StatsService` calcula las estadísticas de la pestaña Resumen. Es el único lugar que las calcula: lo llaman `GET /api/stats` y la herramienta `sales_summary` del servidor MCP, y los dos regresan el mismo `StatsResponse`.

- La venta de un periodo son los pedidos no cancelados que se entregan en él. El dinero cobrado son los pagos que se recibieron en él, también los de pedidos que después se cancelaron.
- Los periodos son día, semana (de lunes a domingo), mes y año. Se calculan en días de calendario de la pastelería y se vuelven instantes con su zona horaria, a la medianoche.
- La venta y el dinero cobrado traen el periodo anterior del mismo tamaño y el cambio en porcentaje, redondeado. Si el periodo anterior fue cero, el porcentaje es `null`.
- PostgreSQL hace las cuentas. `StatsRepository` tiene siete consultas JPQL con `COUNT`, `SUM` y `GROUP BY`, y cada una regresa un record (una proyección) en lugar de entidades.
- Los productos se agrupan por el nombre copiado en el renglón, y los clientes por nombre y teléfono.
- El permiso (`@PreAuthorize` de solo la dueña) está en el servicio y no en el controlador, porque el MCP llama al servicio directo.

### Por qué

Un modelo de lenguaje no es confiable sumando listas largas. Si la herramienta del MCP le diera los pedidos y le pidiera sumarlos, la respuesta podría no coincidir con la pantalla. Con un solo cálculo, la dueña puede comparar lo que le dice la IA con la pestaña y ver el mismo número.

Las cuentas en la base porque un año de pedidos son miles de filas con sus renglones y pagos. Con `SUM` y `GROUP BY`, PostgreSQL regresa unas cuantas filas y Hibernate no arma ningún `Order`.

La fecha de entrega para la venta, porque así piensa la pastelería ("esta semana entregamos 12 pasteles") y coincide con el Calendario. El dinero va por la fecha del pago porque un anticipo de noviembre entró en noviembre, aunque el pastel se entregue en diciembre.

Lo que anotó el equipo usa las mismas reglas que la venta, y lo que cobró las mismas que el dinero cobrado. Así la suma del equipo da exactamente los totales de arriba, y la dueña puede revisar una cuenta con la otra.

### Otras opciones

Traer los pedidos del periodo y sumarlos en Java con streams. Es más fácil de leer y de probar sin base, pero carga miles de objetos para regresar seis números.

Contar la venta por la fecha en que se anotó el pedido. Mide la demanda, pero un pastel de boda anotado en enero para junio contaría como venta de enero.

Agrupar los productos por su id. Se perderían los renglones de productos borrados, que conservan solo su nombre. A cambio, un producto al que le cambiaron el nombre sale dos veces en el periodo del cambio.

Una tabla de clientes con id. Juntaría a "Mariana" y "mariana" con el mismo teléfono, pero cambia el formulario y los datos de todos los pedidos. Por ahora el nombre y el teléfono bastan.

### Pregunta de entrevista

Un pedido se entrega el domingo 20 de diciembre a las 11:30 de la noche en Ciudad de México. En la base está guardado como `2026-12-21T05:30:00Z`. ¿En qué semana cuenta y cómo lo decide el código?

Cuenta en la semana del 14 al 20. `StatsPeriod` arma la semana en días de calendario (lunes 14 a lunes 21, sin incluir) y la convierte a instantes con la zona de la pastelería: el lunes 21 a la medianoche de México son las 06:00 en UTC. Las 05:30 UTC quedan antes de ese corte, así que el pedido entra. Si el código cortara a la medianoche de UTC, el pedido caería en la semana siguiente.

## 35. La pantalla Resumen muestra solo lo que calcula el servidor

15 de diciembre de 2026, fase 29.

### Decisión

La pestaña Resumen lee `GET /api/stats` a través de `statsService.getStats(period, date)`. En modo muestra, `utils/stats.ts` hace las mismas cuentas con los pedidos guardados en el navegador, y sus pruebas usan los mismos pedidos y esperan los mismos números que la prueba de integración del backend.

- La pantalla muestra las seis tarjetas que responde la API: ventas, dinero que entró, lo que más se vende, de dónde vienen, clientes y equipo. Quedan fuera las partes del boceto que el servidor no calcula: la gráfica por día o por mes, lo que falta por cobrar, los sabores favoritos, clientes nuevos contra los que repiten y las solicitudes aceptadas.
- Los productos van por piezas, como los ordena el servidor, sin el selector "por dinero / por cantidad".
- El periodo se cambia con las flechas y con el selector Día, Semana, Mes y Año. La flecha hacia adelante se apaga cuando el periodo ya incluye hoy.
- La pestaña solo aparece para la dueña. Si alguien del equipo abre `#/resumen`, ve un aviso y la app no pide los datos.
- La semana va de lunes a domingo aunque el Calendario empiece en domingo. La pantalla escribe las fechas exactas ("14 al 20 de diciembre").

### Por qué

Si el modo muestra calculara distinto que el servidor, la demo enseñaría números que la app real nunca daría. Las pruebas con los mismos casos amarran las dos versiones: si una regla cambia en un lado y no en el otro, una prueba falla.

Las partes que faltan necesitan consultas nuevas en el backend. Sacarlas del boceto con datos inventados o calcularlas solo en el navegador rompería la regla de la decisión 34: un solo cálculo para la pantalla y para la IA.

Reordenar por dinero los cinco productos con más piezas daría una lista engañosa: podría faltar un producto que vendió poco pero caro.

Esconder la pestaña al equipo evita una pantalla que siempre respondería 403. El aviso sigue ahí por si alguien llega con un link guardado.

### Otras opciones

Pedir los pedidos con `getOrders` y calcular el Resumen siempre en el navegador. Funciona en los dos modos sin endpoint nuevo, pero descarga todos los pedidos y deja dos cálculos que pueden diferir del de la IA.

Agregar ya la gráfica por día. Es lo que más le sirve a una pastelería, pero pide otra consulta (`GROUP BY` por día en la zona de la pastelería) y otra respuesta. Queda como fase aparte.

Guardar el periodo en la dirección (`#/resumen?periodo=mes`). Permitiría compartir el link y volver con el botón de atrás al periodo anterior. Por ahora vive en el estado de la pantalla.

### Pregunta de entrevista

¿Cómo te aseguras de que el modo sin servidor y la API den el mismo número?

Con las mismas reglas escritas dos veces y una prueba en cada lado con los mismos datos y los mismos resultados esperados: el pedido del domingo a las 23:30, el cancelado con anticipo, el periodo anterior en cero. Lo que no se puede compartir es el código, porque uno es SQL y el otro TypeScript, así que la prueba es el contrato. Un detalle que apareció al copiarlas: Java redondea con `HALF_UP` y `Math.round` de JavaScript no redondea igual los negativos (-2.5 da -2), así que hubo que escribir el redondeo a mano.

## 36. La gráfica del Resumen se agrupa por día con SQL nativo

16 de diciembre de 2026, fase 30.

### Decisión

`StatsResponse` trae un campo `series` con la venta de cada día de la semana o del mes, o de cada mes del año, para la gráfica de la tarjeta Ventas. En el periodo de un día va vacía.

- `StatsRepository.salesBy` es una consulta SQL nativa que agrupa con `date_trunc` sobre `delivery_at AT TIME ZONE` la zona de la pastelería. Tiene las mismas reglas que la venta: sin cancelados y por fecha de entrega.
- `StatsService` recorre el periodo completo y pone en cero los días o meses que la base no regresó. La semana tiene siempre 7 barras, el mes de 28 a 31 y el año 12.
- La serie va en la misma respuesta de `/api/stats`, así que `sales_summary` del MCP también la regresa.
- En el frontend, la gráfica está hecha con `span` y Tailwind, sin librería. La barra de hoy (o del mes actual) va en el color fuerte, y debajo una frase dice el mejor día o mes. Para lectores de pantalla, la gráfica es una imagen con esa frase como descripción.
- Los días que todavía no llegan también salen, con los pedidos agendados para ellos, porque el total ya los cuenta.

### Por qué

Los pedidos se guardan en UTC. Agrupar por la fecha UTC pondría un pedido del domingo a las 23:30 de México en el lunes, y la gráfica no sumaría lo mismo que la semana. `AT TIME ZONE` convierte cada instante a la hora local antes de cortar el día, y PostgreSQL ya conoce los cambios de horario de cada zona. JPQL no tiene esa función, así que la consulta tiene que ser nativa.

Los ceros los pone Java porque la base solo puede agrupar lo que existe. Sin ellos, un día sin ventas desaparecería de la gráfica en lugar de verse como una barra baja.

En la misma respuesta porque la pantalla siempre muestra la gráfica junto con el total, y la IA puede contestar "¿cuál fue mi mejor día?" con el mismo número que ve la dueña. Un año agrega 12 números y un mes 31.

Sin librería porque es una sola gráfica de barras simple. Una librería de gráficas pesa más que toda la pantalla y habría que ajustarla a los colores de cada pastelería.

### Otras opciones

Traer la fecha y el total de cada pedido del periodo y agrupar en Java con `atZone(zone).toLocalDate()`. Funciona con JPQL y con cualquier base, pero carga una fila por pedido: para un año, miles.

Guardar en cada pedido una columna con su fecha local de entrega. Permite agrupar con JPQL y un índice, pero duplica un dato que se puede calcular, y si la pastelería cambia de zona horaria la columna queda mal.

Un endpoint aparte, `/api/stats/series`. Separa responsabilidades, pero la pantalla haría dos peticiones para una tarjeta y el MCP necesitaría otra herramienta.

### Pregunta de entrevista

¿Cuándo vale la pena salirse de JPQL y escribir SQL nativo, y qué se pierde?

Cuando se necesita algo que JPQL no tiene y que la base hace mejor, como `AT TIME ZONE` o `date_trunc` aquí. Se pierde la revisión de Hibernate: la consulta usa nombres de tablas y columnas, y un error solo aparece al correrla, por eso necesita una prueba de integración contra la base real. También se pierde la portabilidad a otra base, y el resultado ya no se puede mapear con `SELECT new`: se usa una proyección con interfaz.

## 37. La app carga una ventana de fechas y pide el resto cuando hace falta

16 de diciembre de 2026, fase 31.

### Decisión

Al abrir, la app sigue cargando los pedidos de 90 días atrás a un año adelante. Lo que queda fuera se pide en el momento en que una pantalla lo necesita, y se junta con lo que ya está en memoria.

- `OrdersProvider` guarda la lista de rangos que ya cargó. `ensureRange` pide un rango solo si esos rangos no lo cubren, y una segunda llamada mientras la primera va en camino no pide otra vez. El Calendario lo llama con el mes que se ve, más una semana de cada lado.
- `fetchOrder` pide un pedido suelto con `GET /api/orders/{id}`. Lo usa el detalle (y el formulario de editar) cuando el pedido no está en memoria, por ejemplo uno viejo abierto desde un link. Si el servidor dice que no existe, se ve "No encontramos este pedido"; si falla la red, se puede volver a intentar.
- Buscar pregunta al servidor con `GET /api/orders/search?q=`, 300 ms después de la última letra. Busca en todos los pedidos por nombre (sin importar mayúsculas ni acentos) o por parte del teléfono, del más reciente al más viejo, hasta 50. Es la misma búsqueda que ya usaba la herramienta `search_orders` del MCP.
- Todo lo que llega se junta en la misma lista por id. Un pedido existe una sola vez en memoria, así que si se cobra desde Buscar, el cambio se ve en Hoy y en el Calendario.
- En modo muestra los servicios respetan el rango y buscan con las mismas reglas, para que la app se porte igual con y sin API.

### Por qué

Ya existían el rango en la petición, el índice `(shop_id, delivery_at)` y el límite de dos años por consulta. Lo que faltaba estaba en la interfaz: el Calendario mostraba como libres los días de hace más de 90 días, Buscar no encontraba a un cliente de hace un año y el link a un pedido viejo decía que no existía. Las tres cosas salen de suponer que todo está en memoria.

La ventana inicial cubre lo que se usa a diario (la agenda, los atrasados, lo que falta por cobrar) en una sola petición, y la app sigue funcionando sin internet con eso. Pedir solo el día de hoy haría lenta cada pantalla.

Buscar en el servidor porque el historial completo puede tener miles de pedidos. El límite de 50 evita mandar media base cuando alguien escribe "ma"; la pantalla avisa cuando llega al límite para que escriban más.

Los acentos se quitan de los dos lados: Java normaliza el texto que llega, y en la consulta `translate()` de PostgreSQL cambia las letras con acento del nombre guardado. Así "lucia" encuentra a "Lucía", igual que en el modo muestra.

### Otras opciones

React Query o SWR, que ya resuelven caché por llave, peticiones duplicadas y reintentos. Es lo que usaría en una app más grande. Aquí cada pantalla guardaría su propia copia de los pedidos, y habría que invalidar varias llaves después de cada cambio para que Hoy, el Calendario y Buscar coincidan. Con un solo almacén eso sale solo.

Cargar todo el historial al abrir. Simple, pero crece con cada pedido y en un celular con mala señal tarda más cada mes.

Un índice `pg_trgm` para que `LIKE '%texto%'` no recorra la tabla. Hoy no hace falta: la consulta ya filtra por pastelería primero, y una pastelería con 10,000 pedidos se recorre en milisegundos. Conviene cuando la búsqueda empiece a tardar, y se agrega con una migración de Flyway sin cambiar el código.

La extensión `unaccent` de PostgreSQL para los acentos. Es más completa que `translate()`, pero hay que instalarla en la base, y para nombres en español bastan las vocales con acento, la ü y la ñ.

### Pregunta de entrevista

Si el Calendario pide el mes de junio dos veces seguidas (el usuario da clic rápido), ¿cómo evitas mandar dos peticiones, y por qué ese registro no va en el estado de React?

Antes de pedir, `ensureRange` revisa un `Set` de rangos en camino y la lista de rangos cargados. El `Set` vive en un `useRef`: cambia en el momento, sin esperar a que React vuelva a pintar, así que la segunda llamada ya lo ve aunque llegue en el mismo instante. Con `useState` la segunda llamada leería el valor viejo y pediría otra vez. Además, cambiar ese registro no tiene que redibujar nada; lo que sí se ve (los rangos cargados y los errores) va en estado.

## 38. Por cobrar son los pedidos pendientes con saldo, de cualquier fecha

16 de diciembre de 2026, fase 32.

### Decisión

"Por cobrar" es la suma de lo que deben los pedidos pendientes (ni entregados ni cancelados), de cualquier fecha. Un pastel no sale de la pastelería sin pagarse completo, así que un pedido entregado nunca cuenta como deuda.

- `OrderService.findUnpaid` arma la lista y el total, y lo expone `GET /api/orders/unpaid`. La consulta compara el precio de cada pedido con la suma de sus pagos dentro de la base, con una subconsulta.
- La herramienta `pending_payments` del MCP usa el mismo método. Antes revisaba solo de hoy a 14 días y contaba los entregados con saldo; ahora da el mismo total que la app.
- En el Resumen hay una tarjeta "Por cobrar" al final, fuera de las tarjetas del periodo. Dice cuántos pedidos y cuánto, y aparte cuántos están atrasados (ya pasó su fecha y no se han entregado).
- La pantalla `#/por-cobrar` muestra los pedidos en tres grupos: atrasados, hoy y próximos. La tarjeta y la pantalla piden la lista una vez y después leen cada pedido del almacén: si alguien cobra o entrega un pedido, sale de la lista sin recargar.
- La regla también se aplica al cambiar de estado. `OrderService.changeStatus` responde 400 si se marca entregado un pedido que todavía debe, con el monto que falta. En el detalle, el botón "Marcar entregado" queda desactivado y arriba dice cuánto falta cobrar. El modo muestra hace la misma revisión, y los pedidos de ejemplo entregados ya vienen pagados completos.

### Por qué

Lo que falta por cobrar es una foto de hoy. Si la tarjeta cambiara con la semana elegida, un pedido de enero desaparecería al ver diciembre aunque siga debiendo.

Sin límite de fechas porque un pedido atrasado que sigue pendiente es justo el que hay que revisar: o ya se entregó y nadie lo marcó, o el cliente no vino. Ese grupo va primero en la pantalla.

La suma de pagos va en la base para no traer cada pedido con todos sus pagos solo para descartar los que ya están pagados. La consulta filtra por pastelería y estado antes de sumar.

### Otras opciones

Incluir los entregados con saldo, como hacía la herramienta del MCP. En esta pastelería ese caso no existe, y desde esta fase la API no deja crearlo.

Guardar el saldo en una columna del pedido. Haría la consulta más simple, pero habría que actualizarla con cada pago y cada cambio de precio, y un olvido dejaría el total mal.

Ponerlo dentro de `/api/stats`. Esa respuesta depende del periodo y esta no, y la pantalla de la lista necesita los pedidos completos.

### Pregunta de entrevista

En `SELECT COALESCE(SUM(p.amount), 0) ...`, ¿qué pasaría sin el `COALESCE`?

Un pedido sin pagos no tiene filas que sumar, y `SUM` de ninguna fila da `NULL`, no 0. En SQL, `precio > NULL` no es verdadero ni falso, es desconocido, y el `WHERE` lo descarta. Los pedidos sin anticipo, que son los que más deben, desaparecerían del total.

## 39. Las solicitudes nuevas llegan solas, preguntando cada minuto con ETag

16 de diciembre de 2026, fase 33.

### Decisión

Mientras la app está abierta y a la vista, el almacén de solicitudes vuelve a pedir la bandeja cada 60 segundos. Si llegó una solicitud que no estaba en la carga anterior, se actualiza el globito de Solicitudes y aparece el aviso "Llegó una solicitud de Ana López". En la primera carga no hay aviso. En segundo plano no pregunta; al volver al frente pide la bandeja enseguida, como ya hacía.

En el backend, `GET /api/requests` pasa por el `ShallowEtagHeaderFilter` de Spring, registrado solo para esa ruta en `HttpCacheConfig`. El filtro saca un hash de la respuesta y lo manda en el encabezado `ETag`. Si el navegador manda ese mismo valor en `If-None-Match`, la API responde `304 Not Modified` sin cuerpo.

La respuesta lleva `Cache-Control: no-cache, private`. Spring Security pone `no-store` por defecto en todas las respuestas, y con eso el navegador nunca guardaría la lista ni mandaría `If-None-Match`. Con `no-cache` la guarda, pero la confirma con el servidor cada vez, y convierte el 304 en la lista que ya tenía. Por eso `http.ts` no cambió.

### Por qué

Si un cliente manda su pedido por el link y nadie lo ve en una hora, la pastelería puede perderlo. Antes la solicitud solo aparecía al recargar o al regresar a la app.

Una pastelería recibe pocas solicitudes al día, así que un minuto de retraso no le cuesta nada. Preguntar solo con la app a la vista también cuida el plan gratis de Render: si nadie tiene la app abierta, el servidor puede dormirse.

El filtro de Spring calcula la huella sobre la respuesta real, así que nunca queda vieja. La consulta a la base se sigue haciendo, pero la bandeja de una pastelería es chica y la consulta es barata. Lo que se ahorra es mandar la lista completa cada minuto.

### Otras opciones

SSE (avisos del servidor). El aviso llegaría al instante, pero cada app abierta mantiene una conexión. En Render gratis eso no deja dormir al servidor, las conexiones se cortan y hay que reconectar. Es más código para un caso con pocas solicitudes al día.

Calcular el ETag a mano con la fecha del último cambio de la bandeja. Se ahorraría también la consulta, pero si algún cambio no actualizara esa fecha, la app dejaría de ver solicitudes nuevas sin ningún error visible.

Manejar el ETag en `http.ts`: guardarlo y mandar `If-None-Match` a mano. El navegador ya lo hace con su caché, y así no hay código que mantener.

### Pregunta de entrevista

¿Por qué el ETag no funcionaba hasta cambiar el `Cache-Control`, si el filtro ya lo calculaba?

Spring Security manda `Cache-Control: no-store` por defecto. `no-store` le dice al navegador que no guarde la respuesta, así que no tiene una versión que confirmar ni un ETag que mandar en `If-None-Match`. Al poner `no-cache, private` en esa ruta, Spring Security ya no escribe su encabezado, el navegador guarda la lista solo para ese usuario y la confirma cada vez.

## 40. Las semanas empiezan en lunes y el periodo del Resumen vive en la dirección

16 de diciembre de 2026, fase 34.

### Decisión

El Calendario empieza la semana en lunes, como ya lo hacía el Resumen. El encabezado dice "L M M J V S D", la tira de una semana va de lunes a domingo, y en la vista de mes el día 1 cae en su columna. La cuenta vive en `utils/dates.ts` (`daysSinceMonday` y `startOfWeek`), y la usan las dos pantallas.

El Resumen guarda el periodo en la dirección: `#/resumen?periodo=mes&desde=2026-11-01`. `desde` es siempre el primer día del periodo. Al cambiar de periodo o moverse con las flechas, la dirección se reemplaza (`navigate` con `replace`), igual que el Calendario al elegir un día. Si la dirección trae un periodo que no existe o una fecha que no se entiende, se ve esta semana; una fecha futura cuenta como hoy.

### Por qué

Con el Calendario en domingo y el Resumen en lunes, "esta semana" eran dos cosas distintas. Empezar en lunes también deja juntos el sábado y el domingo al final de la fila, y el fin de semana es cuando una pastelería tiene más pedidos.

Antes el periodo vivía en el estado de la pantalla. Al ir a Por cobrar y regresar, la pantalla se volvía a montar y se perdía: la dueña que revisaba marzo regresaba a esta semana. En la dirección sobrevive a la navegación y a recargar.

Reemplazar la entrada evita que "Atrás" recorra cada periodo que se vio. Después de revisar diez semanas, salir del Resumen sigue siendo un toque.

### Otras opciones

Agregar una entrada al historial por cada cambio de periodo. "Atrás" regresaría al periodo anterior, pero salir del Resumen podría tomar muchos toques.

Guardar el periodo en `sessionStorage`. Sobrevive a la navegación, pero no se puede compartir ni guardar como favorito, y la dirección diría algo distinto de lo que se ve.

Una opción en Ajustes para elegir el día de inicio de semana. Sería otra pantalla que mantener, y `StatsPeriod` en el backend también cuenta las semanas desde el lunes, así que habría que cambiarlo ahí también.

### Pregunta de entrevista

¿Por qué `(date.getDay() + 6) % 7` da los días desde el lunes?

`getDay()` numera desde el domingo: domingo 0, lunes 1, sábado 6. Sumar 6 corre todo un lugar hacia atrás en una rueda de 7: el lunes queda en 7, que con `% 7` es 0, y el domingo en 6. Restar 1 no sirve, porque el domingo daría -1.

## 41. La contraseña es una opción junto al código, y se crea con un código

16 de diciembre de 2026, fase 35.

### Decisión

Cada cuenta puede tener una contraseña, además de entrar con código. Crear la cuenta sigue siendo solo con código.

- `POST /api/auth/login` recibe correo y contraseña y regresa el JWT. Si el correo no existe, si no tiene contraseña o si no coincide, responde 401 con el mismo mensaje: "Correo o contraseña incorrectos." Cuando el correo no tiene contraseña, igual compara contra un hash falso, para que la respuesta tarde lo mismo.
- `POST /api/auth/password` recibe correo, código y contraseña nueva. Con eso se crea la primera contraseña, se cambia y se recupera si se olvidó. Guarda el hash de BCrypt en `users.password_hash` (migración V14) y regresa el JWT.
- La contraseña va de 8 caracteres a 72 bytes. Si no cumple, el código no se gasta y se puede probar con otra.
- Entrar con contraseña tiene dos límites por hora: 20 intentos desde una IP y 10 a un mismo correo.
- `SessionUser` dice si la persona ya tiene contraseña (`hasPassword`), para que la app ofrezca crearla o cambiarla.
- En desarrollo, Ana y Luis tienen la contraseña de prueba de `DevDataSeeder.DEMO_PASSWORD`.

### Por qué

La decisión 9 descartó las contraseñas para no construir la recuperación. Pedir la contraseña nueva junto con un código resuelve eso: el código ya demuestra que el correo es de quien lo escribe, así que el mismo endpoint sirve para crear, cambiar y recuperar.

Entrar con código depende de que llegue el correo. Brevo manda hasta 300 al día y caduca la clave si pasa 90 días sin usarse; con contraseña, la app sigue funcionando aunque el correo falle. También es más rápido para quien entra seguido.

El límite por correo evita que alguien pruebe contraseñas para una sola cuenta cambiando de IP. El costo es que un atacante puede gastar los 10 intentos de una cuenta y dejarla una hora sin poder entrar con contraseña; la persona todavía puede entrar con código.

### Otras opciones

Cambiar todo a contraseña y recuperar con un enlace por correo. Es lo más común, pero quita la entrada con código y obliga a construir el enlace, su vencimiento y su pantalla.

Pedir la contraseña anterior para cambiarla, con la sesión abierta. Protege si alguien toma el celular con la sesión abierta, pero no sirve a quien la olvidó, y habría dos flujos en lugar de uno.

Argon2 en lugar de BCrypt. Es más moderno y Spring Security tiene un `PasswordEncoder` para él, pero BCrypt ya se usaba para los códigos, es el que más se ve en proyectos de Spring y sigue siendo seguro con un costo adecuado.

### Pregunta de entrevista

Si dos contraseñas iguales guardan hashes distintos, ¿cómo sabe BCrypt que la contraseña es correcta?

Cada hash lleva adentro su sal y su costo: `$2a$10$` más 22 caracteres de sal y 31 de hash. `matches` lee la sal y el costo del hash guardado, vuelve a calcular el hash de lo que escribió la persona con esos mismos datos y compara. La sal distinta en cada hash hace que una tabla de hashes precalculados no sirva.

## 42. En la app, la contraseña es una pestaña y se crea desde Ajustes

16 de diciembre de 2026, fase 36.

### Decisión

- La pantalla de entrada tiene dos pestañas: "Con contraseña" y "Con código". Abre en la que la persona usó la última vez en ese celular; la primera vez abre en código, que sirve a todas las cuentas.
- Crear cuenta sigue siendo solo con código, sin pestañas.
- "¿Olvidaste tu contraseña?" usa el mismo paso del código, y en la segunda pantalla pide también la contraseña nueva.
- En Ajustes, una tarjeta dice si la persona ya tiene contraseña y ofrece crearla o cambiarla. Manda un código a su correo y pide código y contraseña nueva en la misma tarjeta.
- El campo de contraseña tiene un botón "Mostrar" en lugar de pedirla dos veces.
- La app revisa las mismas reglas que la API (8 caracteres, 72 bytes) antes de mandarla.
- `/api/auth/me` ahora regresa el correo de la persona, para que Ajustes sepa a dónde mandar el código.
- En modo muestra, la contraseña se guarda como SHA-256 en localStorage. Ana y Luis tienen `pastel-de-prueba`, igual que en el perfil dev de la API.

### Por qué

Recordar el método evita que quien ya usa contraseña tenga que cambiar de pestaña cada vez, y no estorba a quien entra con código.

Ajustes es donde la persona busca cambios de su cuenta. Pedir el código ahí, en lugar de la contraseña anterior, usa el mismo endpoint que "Olvidé mi contraseña", y sirve a quien todavía no tiene una.

En el celular es fácil equivocarse al teclear. Ver lo que se escribió resuelve el error sin agregar otro campo.

### Otras opciones

Una sola pantalla con correo y contraseña, y un enlace "Entrar con código". Le da la prioridad a la contraseña, que la mayoría de las cuentas no tiene al principio.

Pedir la contraseña dos veces. Es lo tradicional, pero con el botón "Mostrar" la segunda casilla solo agrega trabajo.

Guardar la contraseña tal cual en el modo muestra. Es una demo sin datos reales, pero así el código de ejemplo no enseña una mala práctica.

### Pregunta de entrevista

¿Por qué la app revisa la longitud de la contraseña si la API también la revisa?

Para dar el error al instante y no gastar una petición, ni un intento del límite. La regla que cuenta es la de la API: la app solo la repite para responder más rápido, y cualquiera puede saltársela llamando a la API directo.

## 43. La cuenta se crea con contraseña, y entrar con código queda como alternativa

16 de diciembre de 2026, fase 37.

### Decisión

- Crear cuenta pide nombre, pastelería, correo y contraseña. Después llega un código que confirma el correo, y con él la cuenta queda creada con su contraseña en una sola petición: `POST /api/auth/password` con el código del registro.
- La entrada muestra correo y contraseña. Debajo, "Entrar con un código por correo" lleva al camino del código, que tiene su propio botón para regresar.
- Si alguien nunca ha entrado en ese celular, ve la contraseña. Si la última vez usó el código, ve el código.
- Con "Correo o contraseña incorrectos." aparece una línea que dice que quien todavía no tiene contraseña puede entrar con código y crearla en Ajustes.
- La API sigue aceptando cuentas sin contraseña.

### Por qué

Al probar la app publicada, la contraseña quedaba escondida en Ajustes y casi nadie la iba a crear. Pedirla al crear la cuenta hace que la mayoría la tenga desde el primer día, y por eso la entrada la muestra primero.

El código no desaparece del registro: es lo que confirma que el correo es de quien lo escribe. Sin él, cualquiera podría abrir una cuenta con el correo de otra persona.

Las cuentas que agrega un admin al equipo no tienen contraseña la primera vez, y tampoco las que se crearon antes de esta fase. Si la API la exigiera, esas personas no podrían entrar.

### Otras opciones

Pedir la contraseña después del código, en la misma pantalla. La persona escribiría todo en dos lugares y, si el código vence, tendría que volver a pensar en la contraseña. En el primer paso queda junto a los demás datos de la cuenta.

Dejar las pestañas de la fase 36 y abrirlas en contraseña. Funcionaba, pero dos pestañas iguales en peso no dicen cuál es el camino normal.

Exigir la contraseña también en la API. Rompería la entrada de las personas que agrega un admin.

### Pregunta de entrevista

Si la cuenta se crea con contraseña, ¿por qué sigue haciendo falta el código?

Porque la contraseña dice quién va a entrar después, pero no prueba que el correo sea suyo. El código llega a ese correo: si la persona lo escribe, el correo es de ella. Sin esa confirmación, alguien podría registrarse con el correo de otra persona y quedarse con la cuenta.

## 44. En computadora la app es una página normal con barra lateral

### Decisión

- Se quitó el marco de celular y el panel de presentación que lo acompañaba. La app ocupa toda la ventana.
- Desde 1024 px la navegación es una barra lateral, con el logo y el nombre de la pastelería, el botón "Nuevo pedido", las secciones y, abajo, quién entró. Desde 1280 px lleva íconos con su nombre; entre 1024 y 1279 px mide 88 px y el nombre va chico debajo del ícono. Con menos de 1024 px sigue la barra de abajo del celular.
- En la barra lateral Ajustes es una sección más. En el celular se sigue abriendo desde el logo del encabezado.
- La entrada lleva a la izquierda un panel del color de la pastelería con tres líneas sobre lo que hace la app, y a la derecha el formulario.
- El link para clientes y la configuración inicial van sin barra lateral, en una columna del ancho de un celular.
- Mientras cada pantalla recibe su diseño de computadora, se muestra en una columna de hasta 672 px junto a la barra.
- Las secciones (nombre, ícono, dirección y si son solo para la dueña) viven en `utils/sections.ts`, que usan las dos barras.

### Por qué

El marco se puso cuando la app solo tenía diseño de celular: así se veía bien en una computadora y el panel explicaba el proyecto a quien llegaba desde el portafolio. Ya existe el diseño de computadora, y una pastelería que la usa en su mostrador necesita una página que aproveche la pantalla, no un celular dibujado.

La columna de 672 px es un paso intermedio. Las pantallas todavía están hechas para el celular y, estiradas a todo el ancho, las tarjetas y los botones se verían rotos. Así se puede publicar esta fase y cambiar una pantalla a la vez.

Con las secciones en un solo archivo, la barra de abajo y la lateral no pueden quedar distintas: si mañana se agrega una sección, aparece en las dos.

### Otras opciones

Esperar a tener todas las pantallas de computadora y cambiar todo junto. Serían varias semanas sin poder publicar, con un cambio enorme difícil de revisar.

Dejar el marco y solo agregar una opción para quitarlo. Dos formas de ver la app en computadora son el doble de cosas que probar, y la del marco ya no sirve a nadie.

Detectar el dispositivo en lugar del ancho. Una tablet girada o una ventana angosta en la computadora quedarían con el diseño equivocado. Con el ancho, cada quien ve el diseño que le cabe.

### Pregunta de entrevista

¿Por qué el cambio entre celular y computadora depende del ancho de la ventana y no del tipo de dispositivo?

Porque lo que importa es cuánto espacio hay, no qué aparato es. Una ventana angosta en la computadora no tiene lugar para la barra lateral, y una tablet horizontal sí. Con las clases de Tailwind (`lg:` desde 1024 px y `xl:` desde 1280 px) el navegador decide con CSS, sin código que adivine el dispositivo, y el cambio ocurre en vivo al cambiar el tamaño de la ventana.

## 45. En computadora los pedidos son una tabla con el detalle en un panel

### Decisión

- Desde 1024 px, la pantalla de inicio es `OrdersDeskScreen`: una tabla con las columnas Entrega, Cliente, Productos y Pago, y dos pestañas. Hoy agrupa en Atrasados, Por entregar y Entregados; Próximos agrupa por día los siete días siguientes.
- Al elegir un pedido, su detalle se abre en un panel de 440 px a la derecha, encima de la tabla. Se cierra con la equis o con Esc.
- El cobro se abre en un cuadro al centro (`<dialog>` con `showModal`), con el saldo ya escrito.
- La pestaña y el pedido abierto van en la dirección: `#/?vista=proximos&pedido=<id>`. Cambiar de pedido o de pestaña reemplaza la dirección en lugar de agregar una.
- En el celular todo sigue igual. `useIsDesktop` decide qué componente se dibuja.
- El boceto traía una tercera pestaña, "Por cobrar". No se hizo: lo que falta cobrar sigue en Resumen, y lo de hoy aparece en la línea de arriba de la tabla.

### Por qué

En el mostrador la pantalla es ancha, y una tabla deja ver de un vistazo la hora, el cliente, lo que pidió y lo que debe. El panel muestra el detalle sin perder la lista, así que se puede revisar un pedido tras otro sin ir y volver.

Con la pestaña y el pedido en la dirección, recargar la página deja todo como estaba. Si cada clic agregara una entrada al historial, el botón de regresar recorrería uno por uno los pedidos que se vieron.

Aquí no bastan las clases `lg:`. Una tabla y una lista de tarjetas son estructuras distintas, y dibujar las dos para esconder una repetiría cada pedido en la página. Los lectores de pantalla lo encontrarían dos veces, y las pruebas también. `useIsDesktop` usa `matchMedia` con el mismo corte de 1024 px.

`<dialog>` con `showModal` ya trae lo que un cuadro de diálogo necesita: bloquea lo de atrás, deja el foco adentro y se cierra con Esc. Hacerlo a mano es fácil de dejar incompleto.

### Otras opciones

Una ruta propia para el detalle en computadora (`#/pedido/<id>` con la tabla atrás). El detalle quedaría ligado a la pantalla de Hoy, y la ruta del celular tendría dos significados.

Dibujar la tabla y las tarjetas y esconder una con CSS. Es más simple de escribir, pero duplica la página, como se explicó arriba.

Hacer también la pestaña Por cobrar. Sería un segundo lugar para lo mismo que ya está en Resumen.

### Pregunta de entrevista

¿Por qué toda la fila abre el pedido, pero el nombre del cliente además es un link?

El clic en la fila es cómodo con el mouse, pero una fila de tabla no recibe el foco del teclado ni se anuncia como algo que se puede abrir. El link sí: se alcanza con Tab, se abre con Enter y el lector de pantalla dice el nombre del cliente. Así la tabla funciona igual con o sin mouse.

## 46. En computadora el calendario es el mes en grande, con puntos por pedido

### Decisión

- Desde 1024 px el calendario es `CalendarDeskScreen`: el mes completo con celdas altas y, a la derecha, una columna de 340 px con los pedidos del día elegido y el botón para agregar uno ese día.
- Cada pedido del día es un punto, hasta cuatro; con más se ve un +. Los días con seis pedidos o más van en ámbar. Una línea debajo del mes lo explica.
- Arriba hay un botón Hoy y las flechas para cambiar de mes.
- Al elegir un pedido se abre el mismo panel de detalle que en la tabla de pedidos. La dirección guarda el día y el pedido: `#/calendario?dia=2026-12-19&pedido=<id>`.
- La semana empieza en lunes, como en el celular. El boceto la empezaba en domingo, pero eso ya se había decidido en la decisión 40.
- La carga del mes (`useMonthOrders`) y las semanas (`monthWeeks`) pasaron a `utils/calendar.ts`, y las usan los dos calendarios.

### Por qué

En el celular cada día lleva un globito con el número de pedidos. En una celda grande, ese número junto al número del día se confunde: "19" y "5" se leen casi igual. Los puntos dejan ver de lejos qué días están cargados sin leer nada, y el ámbar avisa cuáles conviene no llenar más.

La columna del día hace que la pregunta de siempre ("¿qué entrego el sábado?") se conteste con un clic, sin salir del mes.

Con la carga del mes en un solo gancho, los dos calendarios piden al servidor exactamente los mismos días y no pueden quedar distintos.

### Otras opciones

Escribir los pedidos dentro de cada celda, como Google Calendar. Con cinco o seis pedidos por día las celdas crecerían o se cortarían, y el mes ya no cabría en la pantalla.

Usar el número en lugar de puntos. Es lo que hace el celular, pero en celdas grandes se confunde con la fecha, como se explicó arriba.

### Pregunta de entrevista

Los puntos solo se ven. ¿Cómo sabe una persona con lector de pantalla cuántos pedidos tiene un día?

Cada día es un botón con su propio nombre accesible ("19 de diciembre, 5 pedidos"), y los puntos llevan `aria-hidden`. El lector anuncia el texto completo y no lee los puntos uno por uno. El día elegido se marca con `aria-pressed`.

## 47. Solicitudes y Productos en dos columnas, con la misma pantalla de detalle

### Decisión

- Desde 1024 px, Solicitudes muestra la lista a la izquierda (360 px), con pestañas "Nuevas" y "Respondidas", y a la derecha la solicitud elegida con sus botones. Sin una elegida, se abre la primera de la pestaña.
- Productos hace lo mismo: la lista por categoría a la izquierda (312 px) y a la derecha el producto con su formulario, sus opciones y su catálogo. "Agregar producto" y los modelos del catálogo también se abren a la derecha.
- La columna derecha no es una pantalla nueva: es la misma `RequestDetailScreen` o `ProductFormScreen` del celular. Un contexto de React, `PaneContext`, le avisa que está dentro de un panel, y entonces `BackHeader` quita la flecha de regresar.
- Las direcciones no cambian: `#/solicitud/<id>` y `#/ajustes/productos/<id>` abren la pantalla de dos columnas en computadora y la de una sola en el celular.
- El agrupado por categoría pasó a `utils/productGroups.ts`, porque lo usan las dos listas.

### Por qué

El formulario de producto tiene más de 300 líneas, con grupos de opciones, precios y catálogo. Copiarlo para computadora daría dos formularios que, con el tiempo, se separan: un arreglo en uno y no en el otro. Al reusar la pantalla, lo único distinto en computadora es el marco.

La flecha de regresar sobra en un panel, porque la lista sigue a la vista. Pasar un prop `inPane` por cada pantalla y sus partes internas sería más ruido que un contexto que solo lee `BackHeader` donde hace falta.

Con la misma dirección en los dos tamaños, un link compartido o el botón de atrás funcionan igual en celular y en computadora.

### Otras opciones

Escribir pantallas de detalle propias para computadora, como el boceto, que acomoda la solicitud en dos columnas internas. Se ve mejor en pantalla ancha, pero duplica la lógica de aceptar, rechazar y guardar. Se puede hacer después, ya con la versión reusada funcionando.

Abrir el detalle en un panel encima de la lista, como en Pedidos. Ahí funciona porque la tabla es lo principal y el detalle se consulta un momento. En Solicitudes y Productos el trabajo está en el detalle: se lee, se edita y se guarda, así que merece su columna fija.

### Pregunta de entrevista

¿Por qué un contexto de React y no un prop para decirle a la pantalla que está en un panel?

Porque quien necesita el dato es `BackHeader`, que está varios niveles adentro, y en `ProductFormScreen` hay cuatro encabezados distintos según el estado (cargando, sin producto, editando un grupo, el formulario). Con un prop habría que pasarlo por todas esas ramas. El contexto lo pone una sola vez el marco de dos columnas, y fuera de él vale `false`, así que el celular no cambia.

## 48. El Resumen es la misma pantalla, acomodada en cuadrícula en computadora

### Decisión

- Desde 1024 px, las tarjetas del Resumen forman una cuadrícula de tres columnas. Ventas ocupa dos columnas y dos filas, con la gráfica más alta. A su lado van "Dinero que entró" y "Por cobrar". Abajo siguen lo que más se vende, de dónde vienen, clientes y equipo.
- El selector de periodo y las flechas suben al encabezado, junto al título, como en el boceto.
- No hay una pantalla nueva: `StatsScreen` es la misma en los dos tamaños, y el acomodo sale de clases `lg:` de Tailwind. En la cuadrícula, `lg:order-*` pone Por cobrar junto a Ventas; en el celular sigue al final.
- Quedaron fuera tres cosas del boceto porque la API no las calcula todavía: "Lo favorito en pasteles", cuántas solicitudes del link se aceptaron, y los clientes nuevos contra los que repiten.

### Por qué

A diferencia de Pedidos o del Calendario, aquí la computadora no cambia lo que se hace en la pantalla: se leen las mismas tarjetas con los mismos números. Solo cambia cuánto cabe a la vez. Para eso basta con CSS, y no hace falta decidir con `useIsDesktop` qué componente se dibuja.

Con una sola pantalla, los números del celular y de la computadora salen de la misma llamada a `getStats`. La decisión 34 pide justo eso: que el Resumen y la IA cuenten igual.

Las tarjetas faltantes necesitan consultas nuevas en `StatsService`. Agregarlas solo en la interfaz con datos inventados rompería esa misma regla.

### Otras opciones

Una `StatsDeskScreen` aparte, como en las fases anteriores. Duplicaría la carga, los estados de error y el cálculo de cada tarjeta para cambiar solo el acomodo.

Usar `grid-template-areas` con nombres, como el boceto. Funciona cuando todas las tarjetas existen, pero varias se esconden si no tienen datos (no hay clientes, no hay equipo), y las áreas con nombre dejarían huecos. Con `order` y `col-span` la cuadrícula se reacomoda sola.

### Pregunta de entrevista

¿Cuándo conviene un componente distinto para computadora y cuándo basta con CSS responsivo?

Si cambia la interacción (una tabla con panel en lugar de una lista que abre otra pantalla), conviene otro componente. Si solo cambia el acomodo de lo mismo, CSS. Además, CSS no depende de JavaScript para decidir: no hay parpadeo al cargar y las pruebas en jsdom cubren el mismo código.

## 49. Ajustes, Nuevo pedido, el primer arranque y el link para clientes se acomodan con CSS

### Decisión

- **Ajustes:** en computadora va en dos columnas, tu cuenta a la izquierda y tu pastelería a la derecha. Lleva el encabezado grande de las demás secciones, sin flecha de regresar.
- **Nuevo pedido y Editar pedido:** el formulario queda a la izquierda. A la derecha va una columna de 340 px con el pago, lo que falta por cobrar y el botón de guardar, que no se mueve al bajar (`sticky`).
- **Primer arranque:** en computadora es una tarjeta centrada de 600 px, como el inicio de sesión. La bienvenida usa `justify-center-safe` en lugar de `justify-center`, y así el logo ya no se pega al borde de arriba.
- **Link para clientes:** la tienda usa hasta 1080 px, con los productos de tres en tres. Un producto, los datos del pedido y la confirmación se quedan en una columna centrada.
- Las cuatro son las mismas pantallas del celular, con clases `lg:`. No hay componentes nuevos de computadora.
- En el celular, Cerrar sesión ahora va justo después de la contraseña, junto con lo demás de la cuenta. Antes estaba después del menú de la pastelería.

### Por qué

Ninguna de estas pantallas cambia de interacción en computadora. Lo que cambia es cuánto cabe, así que se resolvió como el Resumen (decisión 48).

El botón de guardar fijo responde a un problema real del formulario: en computadora, con el precio y el botón al final, había que bajar todo el formulario para ver cuánto va a costar el pedido.

`justify-center` centra el contenido aunque no quepa, y lo que sobra arriba queda fuera del área con scroll, donde no se puede ver. `justify-center-safe` centra solo cuando sí cabe; si no, alinea arriba.

En Ajustes no se usó `order` para que el celular conservara su acomodo anterior. Con `order`, lo que se ve y lo que lee un lector de pantalla quedarían en distinto orden, igual que el recorrido con Tab. Mover Cerrar sesión junto a la cuenta tiene sentido y mantiene los dos órdenes iguales.

### Otras opciones

Hacer Ajustes como en el boceto, con un menú a la izquierda y cada sección (Personalizar, Link, Equipo) abierta a la derecha, igual que Productos. Es la versión más completa, pero toca cinco pantallas. Se puede hacer después con el mismo `PaneContext` de la decisión 47.

Hacer el resumen del pedido como en el boceto, con la lista de productos y el total. Por ahora la columna derecha es el mismo bloque de pago del celular.

### Pregunta de entrevista

En el Resumen se usó `lg:order-*` y en Ajustes se evitó. ¿No es contradictorio?

En el Resumen, `order` solo actúa en computadora y únicamente sube Por cobrar junto a Ventas. Lo que lee el lector sigue siendo razonable: primero las tarjetas del periodo y al final lo que no cambia con él. En Ajustes, el `order` habría actuado en el celular, la pantalla que más se usa, y habría movido una acción (Cerrar sesión) a otro lugar en el recorrido con Tab. La regla es que el orden visual y el del HTML no se separen en algo que la persona tiene que operar.

## 50. Lo favorito, las solicitudes del link y los clientes que repiten en el Resumen

### Decisión

- **Lo favorito:** para el producto que aparece en más pedidos del periodo, la opción más pedida de cada grupo, con qué parte de las piezas la llevó. Ejemplo: "Sabor: Chocolate, 57 % de las piezas". Se agrupa por el nombre que quedó copiado en el renglón (`group_name`, `option_name`), igual que Lo que más se vende, y no cuenta cancelados. Los grupos salen en el orden en que aparecen en el pedido, por su posición promedio: así un pedido que se salta un grupo (un pastel sin sabor) no revuelve el orden.
- **Solicitudes del link:** las que llegaron en el periodo, contadas por `created_at`, separadas en aceptadas, rechazadas y sin responder. Se muestran al final de De dónde vienen.
- **Clientes:** un cliente es su nombre más su teléfono, como en Los que más compran. Compraron son los clientes distintos con pedidos no cancelados entregados en el periodo. Repiten son los que ya tenían un pedido no cancelado entregado antes del periodo, en cualquier fecha. Nuevos son el resto.
- Los tres datos van en `StatsResponse`, así que la herramienta `sales_summary` del MCP también los regresa.
- Lo favorito y las solicitudes usan JPQL. Los clientes usan SQL nativo con `WITH`, `EXISTS` y `COUNT(*) FILTER`.

### Por qué

Son preguntas que la pastelería se hace y que el Resumen no contestaba: qué sabor conviene tener siempre listo, si vale la pena compartir el link y si los clientes regresan.

Todo sale de tablas que ya existían, sin migración. Las opciones escogidas ya se guardaban como copia en `order_line_options` (decisión 30), justo para que las estadísticas no dependan de que la opción siga en el catálogo.

Los clientes necesitan SQL nativo por dos cosas. JPQL no puede contar pares distintos (`COUNT(DISTINCT nombre, teléfono)`), y tampoco tiene `FILTER`. Con `WITH` se arma primero la lista de clientes del periodo sin repetidos, y con `EXISTS` se pregunta por cada uno si tiene un pedido anterior. `EXISTS` se detiene en el primer pedido que encuentra, así que no importa cuántas veces haya comprado antes.

Las solicitudes se cuentan por la fecha en que llegaron, no por la fecha en que se respondieron. Así "de las que llegaron esta semana, aceptaste tantas" es una proporción con sentido. Contar por la respuesta mezclaría solicitudes de semanas distintas.

### Otras opciones

Elegir el producto de Lo favorito por piezas, como Lo que más se vende. Así la tarjeta hablaría del mismo producto que aparece primero arriba, pero en los datos de muestra ganaban los cupcakes: una docena cuenta como 12 piezas, aunque haya muchos más pedidos de pastel. Contar pedidos responde mejor a "qué piden más mis clientes". Si dos productos empatan en pedidos, gana el de más piezas.

Mostrar lo favorito de los cinco productos. Llenaría la tarjeta, y el boceto solo pedía uno.

Contar como "repite" solo a quien compró en el periodo anterior, en lugar de en cualquier fecha antes. Eso mide otra cosa (clientes de la semana pasada que volvieron esta semana) y con periodos cortos casi siempre daría cero.

Guardar una tabla de clientes. Daría un id estable y permitiría juntar a la misma persona con dos teléfonos, pero es un cambio grande al modelo y a las pantallas de pedido. Nombre más teléfono es la misma regla que ya usaba Los que más compran.

### Pregunta de entrevista

¿Por qué `EXISTS` y no un `JOIN` con los pedidos anteriores?

Un `JOIN` regresaría una fila por cada pedido anterior del cliente: alguien con diez compras previas aparecería diez veces, y habría que agregar `DISTINCT` para volver a contarlo una vez. `EXISTS` solo pregunta si hay al menos uno, regresa verdadero o falso y deja de buscar en cuanto lo encuentra. Dice exactamente lo que se quiere saber, y con el índice `orders (shop_id, delivery_at)` la búsqueda es corta.

## 51. La entrada recuerda la última cuenta, y borrar la pastelería olvida su marca

### Decisión

- Al entrar, el navegador guarda el correo y el nombre de la persona (`pedidos.lastAccount.v1`). Nunca guarda la contraseña ni el token.
- La siguiente vez, la entrada muestra una tarjeta "Continuar como" con el logo, el nombre, la pastelería y el correo, en el lugar del campo del correo. Solo falta escribir la contraseña, que ya tiene el foco, o tocar "Mandar código".
- "Usar otra cuenta" olvida la cuenta y la marca guardada, y la entrada vuelve a pedir el correo con los colores neutrales.
- Cerrar sesión no olvida nada: es justo cuando sirve la tarjeta.
- Borrar la pastelería olvida la cuenta y regresa la marca a la neutral de `brand.ts`, además de cerrar la sesión.
- El nombre de la pastelería de la tarjeta no se guarda junto a la cuenta. Sale de la marca guardada (`pedidos.brand.v1`), que ya era la de la última pastelería que se abrió en ese navegador.

### Por qué

Antes la entrada ya mostraba el nombre y los colores de la última pastelería, pero no estaban ligados a ninguna cuenta: parecían un inicio rápido y no lo eran. Y al borrar la pastelería nadie borraba esa marca, así que la entrada seguía mostrando una pastelería que ya no existía. En modo muestra el `localStorage` sí se vaciaba, pero el estado de React seguía en memoria con la marca vieja y la pintaba.

Una pastelería casi siempre usa la app en el mismo celular o la misma computadora, con la misma cuenta, así que escribir el correo cada vez sobra.

El correo va también en un campo oculto con `autoComplete="username"`. Sin él, el gestor de contraseñas del navegador no sabe de qué cuenta es la contraseña que ofrece llenar.

### Otras opciones

Guardar varias cuentas, como el selector de cuentas de Google. En una pastelería cada persona entra desde su propio celular; en una computadora compartida, "Usar otra cuenta" basta.

No mostrar la tarjeta y solo dejar el correo ya escrito. Es más simple, pero no deja claro de quién es la cuenta ni cómo cambiarla.

Guardar el nombre de la pastelería junto a la cuenta. Serían dos copias del mismo dato que pueden quedar distintas si alguien cambia el nombre en Personalizar.

### Pregunta de entrevista

¿Guardar el correo en `localStorage` es un riesgo de seguridad?

Poco. El correo no sirve para entrar: hace falta la contraseña o un código que llega a ese correo. Quien tenga el navegador abierto vería a quién pertenece la cuenta, y por eso existe "Usar otra cuenta". Lo que sí sería un riesgo es guardar la contraseña, y no se guarda. El token de la sesión vive en otra clave y se borra al cerrar sesión.

## 52. Una demo pública que corre en el navegador

### Decisión

- `/?demo` abre la app con una pastelería de ejemplo, ya con la sesión de la admin. La entrada tiene un botón "Ver la demo" que lleva ahí.
- En la demo, `isApiEnabled()` regresa `false`, y los servicios usan los datos de ejemplo aunque `VITE_API_URL` esté configurada. Ninguna pantalla sabe que está en la demo.
- Los datos se guardan aparte: `demo.*` en `localStorage` y la base `demo-fotos` en IndexedDB.
- Un aviso fijo dice que los datos son de ejemplo y que la app real usa una API en Java, con un enlace al código y otro para salir.
- Los pedidos de ejemplo ahora cubren 90 días hacia atrás y algunos clientes repiten, para que el Resumen tenga qué comparar. El catálogo de la demo usa dibujos en SVG hechos en el código.

### Por qué

Para ver la app con información había que registrarse, esperar un código por correo y capturar pedidos a mano. Además, la API duerme en el plan gratis y la primera petición tarda alrededor de un minuto. Quien llega desde un portafolio no va a pasar por todo eso.

El modo muestra ya existía para desarrollar sin servidor (decisión 2), así que la demo solo necesitaba una forma de activarlo en producción. Como cada servicio pregunta `isApiEnabled()` y todo lo guardado pasa por `mock/network.ts`, el cambio cupo en esos dos puntos.

El modo vive en la dirección. Una pestaña puede tener la demo y otra la sesión real, recargar no la cierra y el link se puede compartir. El enrutador solo cambia lo que va después del `#`, por eso `?demo` se conserva al navegar.

### Otras opciones

Una cuenta de demo en la API real. Enseñaría el backend funcionando, pero todos compartirían los datos: alguien podría borrarlos o subir una foto indebida, y habría que limitarla y reiniciarla cada noche. También tardaría un minuto en abrir cuando la API duerme.

Guardar en `sessionStorage` que la demo está activa. Se pierde al abrir el link para clientes en otra pestaña, y ese link terminaría buscando la pastelería de ejemplo en la API real.

Publicar la demo como un segundo sitio, compilado sin `VITE_API_URL`. No hace falta tocar el código, pero son dos despliegues que mantener.

### Pregunta de entrevista

¿Cómo evitas que la demo toque datos reales?

Con dos separaciones. En la red, ningún servicio llama a la API mientras `isApiEnabled()` sea `false`, y una prueba falla si la demo intenta usar `fetch`. En el navegador, los prefijos son distintos, y otra prueba borra la pastelería de la demo y revisa que la sesión real siga ahí.

## 53. El proyecto se llama por lo que hace

### Decisión

- El proyecto pasa de `pedidos-automaticos` a `pedidos-pasteleria` en `package.json`, en el servidor MCP y en el emisor del JWT.
- Los paquetes de Java pasan de `com.pedidosautomaticos.api` a `com.pasteleria.pedidos`.
- El historial conserva el nombre anterior.

### Por qué

El nombre venía del inicio del proyecto y prometía algo que la app no hace: los pedidos los captura una persona o los manda el cliente desde el link. La app tampoco tiene nombre propio, porque cada pastelería pone el suyo. `pedidos-pasteleria` describe el contenido sin parecer una marca.

Cambiar el emisor del JWT no cierra sesiones. La API lo escribe en el token, pero al validarlo revisa la firma y la fecha de vencimiento.

### Otras opciones

Cambiar solo lo visible y dejar los paquetes como estaban. Era menos trabajo, pero quien abre el código encontraría dos nombres para lo mismo.

Reescribir el historial para que el nombre anterior no aparezca. Cambiar de nombre es una decisión normal de un proyecto, y el commit que la explica sirve más que esconderla.

### Pregunta de entrevista

¿Qué puede romperse al renombrar los paquetes de una aplicación de Spring Boot?

El compilador encuentra los `import` que faltan, pero no los nombres escritos como texto. Aquí había consultas JPQL con el nombre completo de una clase, como `SELECT new com...Totals(...)`, que fallan hasta que arranca la aplicación. También importa dónde queda la clase con `@SpringBootApplication`: Spring busca componentes desde su paquete hacia abajo, así que todo tiene que moverse junto.

## 54. Revisar los productos dentro de la configuración inicial

19 de diciembre de 2026.

### Decisión

El paso "¿Qué vendes?" ahora tiene dos pantallas. En la primera el admin marca productos típicos. En la segunda, "Revisa tus productos", ve los que quedaron con su precio y puede editarlos o agregar otros antes de llegar a su link.

Editar y agregar abren `ProductFormScreen`, el formulario de Ajustes, con su misma ruta. Con la propiedad `inSetup`, el formulario esconde el catálogo de fotos y regresa a la lista al guardar.

Si el admin regresa a la primera pantalla, `applyTemplates` recibe las plantillas que ya se habían aplicado y solo toca las que cambiaron.

### Por qué

Los productos típicos traen precios inventados. El paso siguiente invita a compartir el link, donde los clientes ven esos precios. Revisarlos antes evita que alguien pida con un precio que no es.

Las plantillas se reconocen por el nombre del producto. Si el admin renombraba "Pay" a "Pay de la casa", regresaba y volvía a guardar, la comparación ya no lo encontraba y creaba otro "Pay". Por eso se recuerda qué se aplicó.

### Otras opciones

Un botón de editar en la primera lista. Esos productos todavía no existen: se crean al guardar. Además, cada fila tendría dos acciones, marcar y editar.

Un formulario corto solo para precios. Sería más rápido de llenar, pero habría que mantener dos editores con las mismas reglas.

### Pregunta de entrevista

¿Cómo reusas una pantalla completa en otro flujo sin duplicarla?

Separo lo que hace de lo que pasa después. `ProductFormScreen` sabe editar y guardar un producto en los dos lugares; una propiedad decide si muestra el catálogo y a dónde va al terminar. Como conserva su ruta, el botón de atrás del celular también funciona dentro de la configuración.

## 55. Quitar Lo favorito de la pantalla del Resumen

20 de diciembre de 2026.

### Decisión

La tarjeta Lo favorito ya no sale en el Resumen. La API la sigue calculando y la regresa en `StatsResponse`, así que la herramienta `sales_summary` del MCP todavía la usa.

### Por qué

La tarjeta decía cuál opción de cada grupo se pidió más en el producto con más pedidos, pero el título no lo explicaba. Al leerla junto a Lo que más se vende, parecía que repetía el mismo dato con otro nombre.

En una conversación con la IA el dato sí tiene contexto: alguien pregunta qué sabor conviene tener listo y la respuesta lo explica.

### Otras opciones

Cambiarle el nombre a "Lo más pedido en Pastel redondo". Se entendía mejor, pero seguía hablando de un solo producto.

Calcular las opciones de cada producto de Lo que más se vende y abrirlas al tocar el producto. Requería cambiar la API, la demo y la tarjeta para un dato que todavía no hace falta en la pantalla.

### Pregunta de entrevista

¿Por qué dejar en la API un dato que la pantalla ya no muestra?

Porque la API tiene otro cliente, el servidor MCP, y la IA sí lo usa. Quitarlo obligaría a tocar el contrato y sus pruebas sin ganar nada. Si después se quiere en la pantalla, el dato ya está ahí.

## 56. Quitar las ayudas que se cerraban

20 de diciembre de 2026.

### Decisión

Resumen y Productos ya no tienen el recuadro de ayuda con su botón de info. Como no queda ninguna pantalla que los use, se borraron el componente `Help.tsx` y el hook `useHelp`, que la decisión 31 había agregado.

### Por qué

Las dos ayudas repetían lo que ya decía otra parte. La de Productos decía lo mismo que su renglón en Ajustes, y la de Resumen hablaba de la IA, que la mayoría de las pastelerías no va a conectar. Quien abre Productos o Resumen ya sabe para qué entró.

Dejar el componente "por si acaso" sería código que nadie usa ni prueba, y que alguien tendría que leer para entender el proyecto.

### Otras opciones

Acortar los textos y dejar el recuadro. Seguiría ocupando el primer lugar de la pantalla para algo que se lee una sola vez.

Mostrar la ayuda solo la primera vez. Era casi lo que ya pasaba, porque al cerrarla se recordaba en el navegador, pero en un celular nuevo o en otro navegador volvía a salir.

### Pregunta de entrevista

¿Cuándo borras un componente que funciona?

Cuando ya nadie lo usa. Git guarda la versión anterior, así que recuperarlo cuesta poco, y mientras tanto el proyecto tiene menos código que mantener.

## 57. Los modelos ya no se ocultan

20 de diciembre de 2026.

### Decisión

La pantalla de un modelo ya no tiene el interruptor "Mostrar en tu link". Todo modelo que se guarda sale en el link. Si la pastelería ya no quiere mostrarlo, lo borra.

El campo `visible` sigue en la base de datos y en la API, y el link sigue sin mostrar los modelos ocultos. La pantalla manda siempre `visible: true`, así que un modelo que estaba oculto se muestra la siguiente vez que alguien lo guarda.

### Por qué

Un modelo oculto solo aparecía en Ajustes. Al registrar un pedido no se usan los modelos, así que ocultarlo era casi lo mismo que borrarlo, pero con dos controles que parecían hacer lo mismo.

Los productos sí conservan su interruptor. Un producto oculto no sale en el link pero sí se puede elegir al registrar un pedido, y eso sirve para lo que solo se vende en la tienda.

### Otras opciones

Dejar el interruptor y explicar mejor la diferencia con borrar. El texto podía mejorar, pero la diferencia seguía sin servirle a nadie.

Quitar también `visible` de la API y de la base de datos. Habría pedido una migración de Flyway, cambiar el contrato y sus pruebas, y el link ya filtra bien con el campo.

### Pregunta de entrevista

¿Por qué dejar en la base de datos un campo que la pantalla ya no cambia?

Porque quitarlo cuesta más que dejarlo: una migración, el DTO, el servicio y sus pruebas. Mientras valga `true`, el campo no estorba. Si después hace falta ocultar modelos otra vez, ya está ahí.
