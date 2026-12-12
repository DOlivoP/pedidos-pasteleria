# Pedidos Automáticos

[![CI](https://github.com/DOlivoP/Pedidos-Automaticos/actions/workflows/ci.yml/badge.svg)](https://github.com/DOlivoP/Pedidos-Automaticos/actions/workflows/ci.yml)

App web para que una pastelería lleve sus pedidos desde el celular: qué lleva cada pastel, cuándo se entrega y cuánto falta por cobrar.

La app de React vive en `frontend/` y la API en Java con Spring Boot y PostgreSQL en `backend/`. Con la API ya funcionan el inicio de sesión, los pedidos, la lista de precios, el link para clientes, la bandeja de solicitudes, el catálogo, las fotos y la marca de cada pastelería: en Ajustes > Personalizar se cambian el nombre, el link, el color y el logo.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `frontend/` | La app de React |
| `backend/` | La API en Spring Boot |
| `docs/` | Decisiones, guías de aprendizaje, exámenes y el mapa de la API pendiente |
| `docker-compose.yml` | PostgreSQL y SeaweedFS (las fotos) para desarrollo |

## Frontend

Necesitas Node.js 22 o más reciente.

```bash
cd frontend
npm install
npm run dev
```

La app abre en http://localhost:5173. Para entrar, escribe `ana@ejemplo.com` (Ana, la dueña) o `luis@ejemplo.com` (Luis, del equipo), o crea una cuenta. Ana puede cambiar precios, marca y equipo; Luis ve los precios sin poder cambiarlos. En modo muestra no se manda ningún correo: la app muestra el código en pantalla.

Sin más configuración, la app funciona sola, en modo muestra, con pedidos de ejemplo guardados en el navegador. Para usar la API, copia `frontend/.env.example` como `frontend/.env.local` (trae `VITE_API_URL=/api`), arranca el backend y reinicia `npm run dev`. Vite manda las peticiones de `/api` a http://localhost:8080. Las pruebas siempre corren en modo muestra.

El formulario para clientes está en http://localhost:5173/#/p/mi-pasteleria y no pide sesión. Lo que mandes ahí aparece en la pestaña Solicitudes de la app. Si agregas modelos en Ajustes → Catálogo, el formulario abre primero con sus fotos.

Las fotos se reducen en el navegador y se guardan en IndexedDB, en la base `pedidos-fotos`. Para empezar de cero, bórrala junto con el `localStorage` desde las herramientas del navegador.

| Comando (en `frontend/`) | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Pruebas de la capa de servicios (Vitest) |
| `npm run lint` | Revisión de estilo con ESLint |
| `npm run build` | Revisa los tipos y genera la versión final en `dist/` |
| `npm run iconos` | Genera los íconos de la app a partir de `public/logo-app.svg` |

## Backend

Necesitas Java 21 y Docker Desktop. Maven no hace falta: el proyecto trae `mvnw`, que lo descarga la primera vez.

1. Copia `.env.example` como `.env` en la raíz. Cambia la contraseña, pon en `JWT_SECRET` una llave tuya (el mismo archivo trae el comando para generarla) e inventa `S3_ACCESS_KEY` y `S3_SECRET_KEY`.
2. Levanta PostgreSQL, SeaweedFS (donde se guardan las fotos) y Mailpit (que atrapa los correos):

   ```bash
   docker compose up -d
   ```

3. Arranca la API:

   ```bash
   cd backend
   ./mvnw spring-boot:run
   ```

Al arrancar, Flyway crea o actualiza las tablas y la API crea el bucket de las fotos si no existe. `spring-boot:run` usa el perfil `dev`, que llena la base con una pastelería, dos personas, pedidos y solicitudes de ejemplo la primera vez. La API escucha en http://localhost:8080:

- http://localhost:8080/api/health revisa que la API esté viva y que alcance la base.
- http://localhost:8080/swagger-ui.html muestra todos los endpoints y deja probarlos desde el navegador.
- http://localhost:8025 es la bandeja de Mailpit, donde llegan los correos con el código para entrar. No sale ninguno hacia afuera.

Casi todos los endpoints piden sesión; los de `/api/public` no, porque son los del link para clientes. Ver una foto tampoco la pide si es un logo o una foto de un modelo visible del catálogo. Para entrar desde la app, usa `ana@ejemplo.com` (la dueña) o `luis@ejemplo.com` (del equipo), o crea una cuenta. Solo la dueña puede cambiar la lista de precios, la marca y el equipo; a los demás la API les responde 403. El código llega por correo a Mailpit, y con el perfil `dev` la app también lo muestra en pantalla. Para mandar correos de verdad, `.env.example` trae las líneas para una cuenta de Gmail con contraseña de aplicación. Para probar en Swagger, pide el código en `POST /api/auth/code`, confírmalo en `POST /api/auth/verify` y pega el `token` en el botón Authorize.

| Comando (en `backend/`) | Qué hace |
|---|---|
| `./mvnw spring-boot:run` | Arranca la API |
| `./mvnw test` | Corre las pruebas. Necesita Docker abierto: las pruebas levantan su propio PostgreSQL y SeaweedFS con Testcontainers |
| `./mvnw package` | Genera el jar en `target/` |

En Windows con PowerShell, usa `.\mvnw` en lugar de `./mvnw`.

## Integración continua

Cada push a `main` y cada pull request corren en GitHub Actions (`.github/workflows/ci.yml`). Hay dos trabajos en paralelo: el del backend corre `./mvnw -B verify`, con las pruebas de Testcontainers, y el del frontend corre `npm ci`, ESLint, Vitest y el build. Los resultados se ven en la pestaña Actions del repositorio. Si algo falla, la insignia de arriba se pone roja.

## Publicación

En línea:

- App: https://pedidos-automaticos.pages.dev
- API: https://pedidos-api-dibh.onrender.com/api/health

La app se publica gratis en servicios separados: la API en Render con Docker (`backend/Dockerfile`), la base en Neon, las fotos en Backblaze B2, el correo con Brevo y la app en Cloudflare Pages. La API usa el perfil `prod` (`application-prod.properties`), que lee todo de variables de entorno. Los pasos están en `docs/despliegue.md`.

En el plan gratis la API se duerme tras 15 minutos sin visitas y tarda alrededor de un minuto en despertar; mientras tanto, la app muestra "Despertando el servidor".

## Documentación

- `docs/decisiones.md`: las decisiones del proyecto, por qué se tomaron y qué otras opciones había.
- `docs/api-pendiente.md`: los endpoints que necesita la app y lo que falta construir.
- `docs/despliegue.md`: cómo publicar la app paso a paso.
- `docs/aprendizaje/`: cómo funciona cada pieza del backend por dentro.

## Stack

Frontend: React 19, TypeScript, Vite, Tailwind CSS y PWA, con pruebas en Vitest.

Backend: Java 21, Spring Boot 4.2, Spring Data JPA, Spring Security con JWT, Flyway y PostgreSQL 18, con pruebas en JUnit 5, Mockito, MockMvc y Testcontainers.
