# App de pedidos para pastelerías

[![CI](https://github.com/DOlivoP/Pedidos-Automaticos/actions/workflows/ci.yml/badge.svg)](https://github.com/DOlivoP/Pedidos-Automaticos/actions/workflows/ci.yml)

App web para que una pastelería lleve sus pedidos desde el celular: qué lleva cada pastel, cuándo se entrega y cuánto falta por cobrar. Los clientes también pueden mandar su pedido desde un link, y llega a una bandeja para que la pastelería lo revise. Y el admin puede conectar Claude, u otro asistente de IA, para preguntarle por sus pedidos o pedirle que capture uno a partir de un chat con su cliente.

Es una app full stack: React con TypeScript en el frontend y una API REST en Java 21 con Spring Boot y PostgreSQL.

**Ver la demo:** https://pedidos-automaticos.pages.dev/?demo

Abre al instante, con pedidos de ejemplo y sin crear una cuenta. Corre completa en el navegador, así que no usa la API.

**La app con la API en Java:** https://pedidos-automaticos.pages.dev

Crea una cuenta con tu correo y una contraseña; te llega un código de 6 números para confirmar el correo. Después entras con la contraseña, o con un código si lo prefieres. La primera vez, la app te lleva por los pasos para configurar tu pastelería. La API está en un plan gratis que se duerme tras 15 minutos sin visitas, así que la primera carga puede tardar alrededor de un minuto.

**Documentación de la API:** https://pedidos-api-dibh.onrender.com/swagger-ui.html

## Capturas

<table>
  <tr>
    <td align="center"><img src="docs/capturas/hoy.png" width="220" alt="Pedidos de hoy"><br>Pedidos de hoy</td>
    <td align="center"><img src="docs/capturas/calendario.png" width="220" alt="Calendario del mes"><br>Calendario</td>
    <td align="center"><img src="docs/capturas/detalle-pedido.png" width="220" alt="Detalle de un pedido"><br>Detalle de un pedido</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/capturas/formulario-clientes.png" width="220" alt="Formulario para clientes"><br>Link para clientes</td>
    <td align="center"><img src="docs/capturas/solicitudes.png" width="220" alt="Bandeja de solicitudes"><br>Solicitudes</td>
    <td align="center"><img src="docs/capturas/configuracion-inicial.png" width="220" alt="Configuración inicial"><br>Configuración inicial</td>
  </tr>
</table>

Los nombres y pedidos de las capturas son inventados.

## Qué hace

- Muestra los pedidos del día, con los atrasados primero, y un calendario del mes con la carga de trabajo.
- Lleva el anticipo y lo que falta por cobrar de cada pedido.
- Cada pastelería da de alta sus productos con grupos de opciones (tamaño, sabor, extras) y la app calcula el precio de cada renglón. El pedido guarda una copia de lo acordado, así que subir un precio no cambia los pedidos viejos.
- Da un link para que los clientes manden su pedido, con un catálogo de fotos para pedir "uno así". Lo que mandan llega a Solicitudes, y al aceptarlo se abre el formulario de pedido ya lleno.
- Guarda fotos de referencia y del pastel terminado en cada pedido.
- Tiene roles: el admin cambia productos, marca y equipo; el resto del equipo captura y consulta.
- Cada pastelería pone su nombre, logo y color, y la app revisa que el color se lea bien con texto blanco.
- Tiene un servidor MCP: el admin conecta Claude con una llave y le pregunta qué entrega el sábado o quién le debe, o le pega un chat de WhatsApp para que cotice y cree el pedido. El modelo lo pone su asistente, así que a la pastelería no le cuesta nada.- Se instala como app en el celular y sigue abriendo sin internet.

## Arquitectura

```mermaid
flowchart LR
    equipo["Admin y equipo<br/>(celular)"] --> app
    cliente["Clientes<br/>(link público)"] --> app
    ia["Claude u otro<br/>asistente de IA"] -->|"MCP + llave"| api
    app["App React PWA<br/>Cloudflare Pages"] -->|"REST + JWT"| api["API Spring Boot<br/>Render, en Docker"]
    api --> db[("PostgreSQL<br/>Neon")]
    api --> fotos[("Fotos en S3<br/>Backblaze B2")]
    api --> correo["Correo<br/>Brevo"]
```

La API está en capas: `controller`, `service`, `repository`, `model` (entidades JPA), `dto`, `security`, `exception` y `config`. Los controladores reciben y regresan DTOs, nunca entidades, y todos los errores salen con el mismo formato (`ProblemDetail`) desde un `@RestControllerAdvice`.

En el frontend, las pantallas nunca llaman a `fetch`: todo pasa por una capa de servicios. Esa capa habla con la API o, si no hay API configurada, guarda datos de ejemplo en el navegador. Así la app se puede probar sola, y las pruebas del frontend no necesitan servidor.

Todo se publica en planes gratis: la API en Render, la base en Neon, las fotos en Backblaze B2, el correo con Brevo y la app en Cloudflare Pages.

## Decisiones técnicas

Cada decisión está explicada en [`docs/decisiones.md`](docs/decisiones.md), con las otras opciones que había y la pregunta que haría un entrevistador. Algunas:

- **Entrar con código o con contraseña.** La API manda un código de 6 números por correo, lo guarda con BCrypt y, si es correcto, entrega un JWT firmado. La contraseña es opcional: se crea con un código, se guarda con BCrypt y el error no dice si el correo existe. Spring Security revisa el token en cada petición (decisiones 9, 16, 21, 41 y 42).
- **Cada pastelería ve solo lo suyo.** La pastelería de cada petición sale del token, no de algo que mande la app. El rol se lee de la base en cada petición, así que quitar a alguien del equipo tiene efecto de inmediato (decisión 20).
- **La base cambia con migraciones de Flyway**, nunca con `ddl-auto=update`. Una migración que borra datos trae su propia prueba: lleva la base a la versión anterior, la llena con casos de cada tipo, la corre y revisa lo que quedó (decisiones 14 y 24).
- **Pruebas contra servicios reales.** Las pruebas de integración levantan PostgreSQL y un almacenamiento S3 en Docker con Testcontainers, en lugar de una base en memoria. GitHub Actions corre las pruebas de los dos lados en cada push (decisión 22).
- **El dinero es `BigDecimal`**, y el precio sugerido se calcula en el servidor con las mismas reglas que en la app (decisiones 10 y 17).
- **Límite de peticiones en el link público**, para que nadie llene la bandeja de una pastelería con solicitudes falsas (decisión 17).
- **Servidor MCP con Spring AI.** Seis herramientas que llaman a los mismos servicios que los controladores, así que valen las mismas validaciones y el mismo filtro por pastelería. El admin entra con una llave que la API guarda como hash SHA-256, en una cadena de Spring Security aparte para `/mcp`. Una prueba conecta un cliente MCP real y revisa que cada llave vea solo su pastelería (decisión 26).

## Correrla en tu computadora

### Solo la app, con datos de ejemplo

Necesitas Node.js 22 o más reciente.

```bash
cd frontend
npm install
npm run dev
```

Abre http://localhost:5173 y entra con `ana@ejemplo.com` (el admin) o `luis@ejemplo.com` (del equipo), con código o con la contraseña `pastel-de-prueba`. No se manda ningún correo: la app muestra el código en pantalla. El formulario para clientes está en http://localhost:5173/#/p/mi-pasteleria.

Los datos se guardan en el navegador. Para empezar de cero, borra el `localStorage` y la base `pedidos-fotos` de IndexedDB desde las herramientas del navegador.

### Con la API

Necesitas Java 21 y Docker Desktop. Maven no hace falta: el proyecto trae `mvnw`.

1. Copia `.env.example` como `.env` en la raíz. Cambia la contraseña de la base, pon en `JWT_SECRET` una llave tuya (el archivo trae el comando para generarla) e inventa `S3_ACCESS_KEY` y `S3_SECRET_KEY`.
2. Levanta PostgreSQL, SeaweedFS (las fotos) y Mailpit (atrapa los correos) con `docker compose up -d`.
3. Arranca la API con `cd backend` y `./mvnw spring-boot:run`. En PowerShell es `.\mvnw`.
4. Copia `frontend/.env.example` como `frontend/.env.local` y reinicia `npm run dev`.

Con el perfil `dev`, la API llena la base con una pastelería, dos personas y pedidos de ejemplo la primera vez. Direcciones útiles:

- http://localhost:8080/swagger-ui.html: todos los endpoints, para probarlos desde el navegador.
- http://localhost:8080/api/health: revisa que la API esté viva y alcance la base.
- http://localhost:8025: la bandeja de Mailpit, donde llegan los códigos para entrar.

Para probar en Swagger, pide el código en `POST /api/auth/code`, confírmalo en `POST /api/auth/verify` y pega el `token` en el botón Authorize.

### Comandos

| Dónde | Comando | Qué hace |
|---|---|---|
| `frontend/` | `npm test` | Pruebas con Vitest |
| `frontend/` | `npm run lint` | Revisión con ESLint |
| `frontend/` | `npm run build` | Revisa los tipos y genera `dist/` |
| `backend/` | `./mvnw test` | Pruebas con JUnit, MockMvc y Testcontainers (necesita Docker abierto) |
| `backend/` | `./mvnw package` | Genera el jar en `target/` |

## Estructura

| Carpeta | Qué hay |
|---|---|
| `frontend/` | La app de React |
| `backend/` | La API en Spring Boot |
| `docs/decisiones.md` | Las decisiones del proyecto y por qué se tomaron |
| `docs/aprendizaje/` | Cómo funciona cada pieza del backend por dentro |
| `docs/despliegue.md` | Cómo publicar la app paso a paso |
| `docker-compose.yml` | PostgreSQL, SeaweedFS y Mailpit para desarrollo |

## Stack

**Frontend:** React 19, TypeScript, Vite, Tailwind CSS y PWA, con pruebas en Vitest.

**Backend:** Java 21, Spring Boot 4.2, Spring Data JPA, Spring Security con JWT, Bean Validation, Flyway, PostgreSQL 18, Spring AI (servidor MCP) y springdoc-openapi, con pruebas en JUnit 5, Mockito, MockMvc y Testcontainers.

**Infraestructura:** Docker, GitHub Actions, Render, Neon, Backblaze B2, Brevo y Cloudflare Pages.

---

Hecho por Daniel Olivo · [Portafolio](https://danielolivo-omega.vercel.app/)
