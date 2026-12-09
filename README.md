# Pedidos Automáticos

App web para que una pastelería lleve sus pedidos desde el celular: qué lleva cada pastel, cuándo se entrega y cuánto falta por cobrar.

Por ahora solo existe la interfaz. Los datos son de ejemplo y se guardan en el navegador. La siguiente etapa es una API en Java con Spring Boot y PostgreSQL.

## Cómo correrla

Necesitas Node.js 22 o más reciente.

```bash
npm install
npm run dev
```

La app abre en http://localhost:5173. Para entrar, escribe `ana@ejemplo.com` o `55 1234 5678`, o crea una cuenta. Como todavía no hay backend, no se manda ningún correo ni SMS: la app muestra el código en pantalla.

El formulario para clientes está en http://localhost:5173/#/p/mi-pasteleria y no pide sesión. Lo que mandes ahí aparece en la pestaña Solicitudes de la app. Si agregas modelos en Ajustes → Catálogo, el formulario abre primero con sus fotos.

Las fotos se reducen en el navegador y se guardan en IndexedDB, en la base `pedidos-fotos`. Para empezar de cero, bórrala junto con el `localStorage` desde las herramientas del navegador.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Pruebas de la capa de servicios (Vitest) |
| `npm run lint` | Revisión de estilo con ESLint |
| `npm run build` | Revisa los tipos y genera la versión final en `dist/` |
| `npm run iconos` | Genera los íconos de la app a partir de `public/logo-app.svg` |

## Cómo está organizada

- `src/screens/`: las pantallas (hoy, calendario, detalle, formulario, búsqueda, entrada, ajustes, lista de precios, catálogo, solicitudes y el formulario público para clientes).
- `src/services/`: todo el acceso a datos. Las pantallas nunca leen datos directo; cuando llegue la API, solo cambia esta carpeta.
- `src/types/`: los tipos, pensados con la misma forma que tendrán los DTOs de la API.
- `src/config/brand.ts`: nombre, logo y colores de la pastelería.
- `docs/decisiones.md`: las decisiones del proyecto y por qué se tomaron.

## Stack

React 19, TypeScript, Vite, Tailwind CSS y PWA. Pruebas con Vitest.
