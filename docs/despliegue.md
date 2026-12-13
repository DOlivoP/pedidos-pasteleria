# Publicar la app paso a paso

Esta guía publica la app con servicios gratis que no piden tarjeta. Las cuentas las creas tú y los secretos los pegas tú en cada panel; nunca van al repositorio. Los nombres de los botones pueden cambiar con el tiempo, pero los datos que hay que llenar son los mismos.

| Pieza | Servicio | Qué guarda |
|---|---|---|
| Base de datos | Neon | PostgreSQL |
| Fotos | Backblaze B2 | Los archivos de las fotos |
| Correo | Brevo | Manda el código para entrar |
| API | Render | El contenedor de Spring Boot |
| App | Cloudflare Pages | Los archivos de React ya compilados |

El orden importa: la API necesita los datos de la base, las fotos y el correo, y la app necesita la dirección de la API. Al final, la API necesita la dirección de la app para CORS.

Ve llenando esta lista en un archivo de notas local (no en el repositorio). Son las variables que vas a pegar en Render:

```
POSTGRES_HOST=
POSTGRES_DB=
POSTGRES_USER=
POSTGRES_PASSWORD=
JWT_SECRET=
S3_ENDPOINT=
S3_REGION=
S3_BUCKET=
S3_ACCESS_KEY=
S3_SECRET_KEY=
MAIL_HOST=smtp-relay.brevo.com
MAIL_PORT=2525
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_SMTP_AUTH=true
MAIL_STARTTLS=true
MAIL_FROM=
CORS_ALLOWED_ORIGINS=
```

## 1. La llave de los tokens

Genera una llave nueva, distinta de la de tu `.env` de desarrollo. En PowerShell:

```powershell
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

Funciona en Windows PowerShell 5.1 y en PowerShell 7. La forma corta, `RandomNumberGenerator::GetBytes(32)`, solo existe en PowerShell 7 y en la 5.1 da "no contiene ningún método llamado GetBytes".

Ponla en `JWT_SECRET`. Si algún día se filtra, generas otra y todas las sesiones se cierran.

## 2. Neon: la base de datos

1. Entra a https://neon.com y crea una cuenta (puedes usar tu cuenta de GitHub).
2. Crea un proyecto llamado `pedidos`, con la versión más reciente de PostgreSQL que ofrezca (en desarrollo usamos la 18) y la región **AWS US East 2 (Ohio)**, la misma zona donde va a estar la API.
3. En Connect, desactiva "Connection pooling" para ver la dirección directa (la que no dice `-pooler`). Flyway necesita la conexión directa para las migraciones.
4. De la cadena de conexión `postgresql://USUARIO:CONTRASEÑA@HOST/BASE?sslmode=require`, copia cada parte a `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST` y `POSTGRES_DB`. La contraseña sale con asteriscos; "Show password", en el mismo diálogo, la muestra para copiarla. No toques "Reset password": cambia la contraseña y la anterior deja de servir.

Al terminar el proyecto, Neon ofrece conectar un asistente de IA. No hace falta para nada de esta guía. Si al volver a entrar Neon muestra otra vez la bienvenida, entra directo al proyecto desde la lista para no crear uno nuevo.

La base empieza vacía. Flyway crea las tablas la primera vez que arranca la API, y el perfil `prod` no carga datos de ejemplo.

## 3. Backblaze B2: las fotos

1. Crea una cuenta en https://www.backblaze.com/sign-up/cloud-storage.
2. En Buckets, crea una cubeta **privada** con un nombre único, por ejemplo `pedidos-fotos-` más algo tuyo. Las fotos las sirve la API, así que la cubeta nunca es pública.
3. En la página de la cubeta aparece el Endpoint, por ejemplo `s3.us-west-004.backblazeb2.com`. Pon `https://` más ese valor en `S3_ENDPOINT`, la parte del medio (`us-west-004`) en `S3_REGION` y el nombre de la cubeta en `S3_BUCKET`.
4. En la cubeta, en Lifecycle Settings, escoge "Keep only the last version". Con el valor por defecto ("Keep all versions"), cada foto que la app borra se queda como versión oculta y sigue ocupando espacio del plan gratis.
5. En Application Keys, crea una llave que solo tenga acceso a esa cubeta, con lectura y escritura. "Allow List All Bucket Names" puede quedar apagado. Al tocar "Create New Key" aparece un recuadro con `keyID` y `applicationKey`: copia los dos antes de cerrarlo. `keyID` va en `S3_ACCESS_KEY` y `applicationKey` en `S3_SECRET_KEY`.

Después de crearla, la lista de llaves solo muestra el `keyID` de cada una (el de la Master Application Key es corto; el de tu llave es largo y termina en `...0001`). Ninguno de los dos es el secreto, y el `applicationKey` ya no se vuelve a ver. Si no lo copiaste, crea otra llave igual y borra la anterior. Si la API se cae al arrancar con `S3Exception ... Status Code: 403` en `headBucket`, casi siempre es porque `S3_ACCESS_KEY` y `S3_SECRET_KEY` no son la pareja de una misma llave.

## 4. Brevo: el correo

Render no deja usar los puertos 465 y 587 en el plan gratis, así que Gmail no sirve desde ahí. Brevo acepta el puerto 2525 y manda hasta 300 correos al día gratis.

Conviene crear antes una cuenta de Gmail solo para la app (tipo "Para uso personal"; la de uso laboral lleva a Google Workspace, que es de pago). Así el correo personal no le aparece a los clientes como remitente.

1. Crea una cuenta en https://www.brevo.com. Si entras con "Sign up with Google" usando la cuenta de la app, esa dirección queda verificada como remitente sin más pasos.
2. Si usas otra dirección, en Remitentes agrégala y verifícala: Brevo le manda un correo para confirmar.
3. En SMTP y API, pestaña SMTP, genera una clave SMTP. Brevo primero pide un código que manda por correo. En el formulario:
   - Variante: Estándar (64 caracteres). La corta existe para programas que no aceptan contraseñas largas.
   - Vencimiento: "Sin vencimiento" o una fecha. Si escoges fecha, ese día los correos dejan de salir hasta que generes otra clave.

   La clave se ve una sola vez. Cópiala a `MAIL_PASSWORD` y el "Iniciar sesión" de esa página a `MAIL_USERNAME`.
4. Pon en `MAIL_FROM` el nombre y la dirección verificada, por ejemplo `Pedidos <tu-cuenta@gmail.com>`.

La página muestra el puerto 587, pero en `MAIL_PORT` va 2525. No actives el bloqueo de claves SMTP por IP: Render no le da a la API una IP fija y Brevo rechazaría sus correos. Brevo también caduca cualquier clave que pase 90 días sin usarse, así que si nadie entra a la app en tres meses hay que generar otra.

Si el remitente es de Gmail y lo manda Brevo, algunos correos pueden caer en spam, porque el dominio que firma no es el de Gmail. En la primera prueba el código llegó a la bandeja de entrada, pero puede cambiar según el proveedor de quien lo recibe. Se arregla del todo con un dominio propio, que por ahora no tenemos. La app ya le dice a la persona que revise la carpeta de spam.

## 5. Render: la API

1. Crea una cuenta en https://render.com con tu cuenta de GitHub, sin agregar método de pago: así, si algún día se acaba lo gratis, Render suspende el servicio en lugar de cobrar.
2. New > Web Service. Si el repositorio no aparece en la lista, en Credentials, junto a tu cuenta, toca Configure: se abre GitHub para instalar la app de Render. Escoge "Only select repositories" y solo `Pedidos-Automaticos`.
3. Llena:
   - Name: `pedidos-api`. Si el nombre ya existe en Render, la dirección lleva un sufijo, como `https://pedidos-api-dibh.onrender.com`.
   - Region: Ohio (US East).
   - Branch: `main`.
   - Root Directory: `backend`. Si al escribirlo aparecen sugerencias, no las cierres con Escape: borra lo escrito.
   - Language o Runtime: Docker. Render encuentra el `Dockerfile` solo.
   - Instance Type: **Free**. Render deja marcado por defecto el plan de $7 al mes; revisa que abajo diga `$0 / month` antes de crear.
4. En Environment Variables, toca "Add from .env" y pega tu lista completa. Para `CORS_ALLOWED_ORIGINS` pon la dirección que tendrá la app, `https://NOMBRE-DEL-PROYECTO.pages.dev`, con el nombre que vas a usar en Cloudflare (la API no arranca si esa variable falta). Después revisa que `MAIL_FROM` haya quedado completa: es la única con un espacio.
5. En la configuración avanzada, pon `/api/health` como Health Check Path. Si aparece la opción Auto-Deploy con "After CI Checks Pass", escógela: así solo se publica lo que pasó el CI.

   Ojo con el Root Directory: Render despliega por su cuenta solo si el push trae cambios en `backend/`, y en la práctica mira el último commit del push. Si subes varios commits y el último solo toca `docs/` o `frontend/`, los cambios de la API que venían antes no se publican y Render no deja ningún aviso. En ese caso entra al servicio y usa Manual Deploy → Deploy latest commit.
6. Crea el servicio. La primera vez tarda varios minutos: construye la imagen y Flyway crea las tablas.
7. Abre `https://TU-API.onrender.com/api/health`. Debe responder `{"status":"ok","database":"ok"}`.

Si falla, el log del servicio dice por qué. Los errores más comunes son una variable mal copiada (la API dice cuál falta), la contraseña de Neon con un carácter de más o la pareja de llaves de Backblaze equivocada (ver el paso 3). Al corregir una variable, "Save, rebuild and deploy" vuelve a intentarlo.

## 6. Cloudflare Pages: la app

1. Crea una cuenta en https://dash.cloudflare.com/sign-up/pages, de preferencia con tu cuenta de GitHub.
2. Workers & Pages > Create. La primera pantalla crea un Worker, que queda en `workers.dev`; abajo, en "Need to use the legacy Pages workflow?", toca "Continue to Pages" y luego "Import an existing Git repository".
3. Toca Connect GitHub y, en GitHub, escoge "Only select repositories" con solo `Pedidos-Automaticos`.
4. Llena:
   - Project name: el mismo que pusiste en `CORS_ALLOWED_ORIGINS`. Debajo, Cloudflare muestra la dirección que va a tener.
   - Production branch: `main`.
   - Framework preset: None. Con los tres campos de abajo llenos a mano no hace falta otro.
   - Build command: `npm run build`.
   - Build output directory: `dist`.
   - Root directory: `frontend`.
   - Variable de entorno `VITE_API_URL` = `https://TU-API.onrender.com/api`.

   La versión de Node la toma de `frontend/.nvmrc`. Si el build usa otra, agrega la variable `NODE_VERSION` = `24`.
5. Save and Deploy. El build tarda menos de un minuto y la app queda en `https://NOMBRE-DEL-PROYECTO.pages.dev`.

`VITE_API_URL` se mete en el JavaScript al compilar. Si cambias la dirección de la API, hay que volver a publicar la app.

## 7. Probar las dos juntas

1. Si el nombre del proyecto de Cloudflare no quedó igual al que pusiste en `CORS_ALLOWED_ORIGINS`, corrígelo en Render: la dirección exacta, sin `/` al final. Render reinicia la API.
2. Abre la app, toca "Crear una", y crea tu pastelería con tu correo. Si la API estaba dormida, primero sale "Despertando el servidor". El código llega por Brevo.
3. Prueba lo principal: crear un pedido, subir una foto, agregar un modelo al catálogo y abrir el link para clientes en otra ventana.

## Qué revisar después

- **El límite por IP.** La API usa `server.forward-headers-strategy=native`, que confía en el header `X-Forwarded-For` solo si el proxy tiene una IP interna. Si con varias personas distintas sale "Demasiadas peticiones", el proxy de Render no está en esas IPs y hay que ajustar `server.tomcat.remoteip.internal-proxies`.
- **El consumo.** En Neon (Usage), en Render (Billing > Included usage) y en Backblaze (Caps & Alerts) se ve cuánto se ha usado del plan gratis.
- **La API dormida.** Tras 15 minutos sin visitas se duerme. La siguiente visita tarda alrededor de un minuto, y la app muestra "Despertando el servidor".
- **Las claves que caducan.** La clave SMTP de Brevo deja de servir tras 90 días sin uso, o en la fecha de vencimiento si escogiste una. Cuando pase, el inicio de sesión responde "No pudimos mandar el correo": genera otra clave y cámbiala en `MAIL_PASSWORD`.
