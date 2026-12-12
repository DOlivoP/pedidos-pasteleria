import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'
import { brand } from './src/config/brand.ts'

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Pone los datos de la marca en index.html, donde dice %BRAND_NAME%, %BRAND_DESCRIPTION%, etc. */
function brandHtml(): Plugin {
  const values: Record<string, string> = {
    BRAND_NAME: brand.name,
    BRAND_SHORT_NAME: brand.shortName,
    BRAND_DESCRIPTION: brand.description,
    BRAND_THEME_COLOR: brand.themeColor,
  }
  return {
    name: 'brand-html',
    transformIndexHtml: (html) => html.replace(/%(BRAND_[A-Z_]+)%/g, (match, key: string) => (key in values ? escapeHtml(values[key]) : match)),
  }
}

export default defineConfig({
  // En desarrollo, las peticiones a /api van a Spring Boot. Así la app y la API parecen del
  // mismo origen y el navegador no pide permisos de CORS. /mcp también, para que la dirección del
  // servidor MCP que muestra "Conectar con IA" funcione en desarrollo.
  server: {
    proxy: { '/api': 'http://localhost:8080', '/mcp': 'http://localhost:8080' },
  },
  plugins: [
    react(),
    tailwindcss(),
    brandHtml(),
    // Convierte la página en una app instalable (PWA) que abre aunque no haya internet.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: `${brand.name} · Pedidos`,
        short_name: brand.shortName,
        description: brand.description,
        lang: 'es-MX',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: brand.themeColor,
        theme_color: brand.themeColor,
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Guarda en el celular todo lo necesario para abrir la app sin internet.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,jpg,woff2}'],
      },
    }),
  ],
  test: {
    // jsdom simula el navegador (window, localStorage) para probar los servicios.
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Las pruebas usan siempre los datos de ejemplo, aunque tu .env.local apunte a la API.
    env: { VITE_API_URL: '' },
  },
})
