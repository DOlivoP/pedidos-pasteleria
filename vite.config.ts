import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Convierte la página en una app instalable (PWA) que abre aunque no haya internet.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Mi Pastelería · Pedidos',
        short_name: 'Pedidos',
        description: 'Los pedidos de Mi Pastelería: hoy, calendario y cobros.',
        lang: 'es-MX',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#fbe3e0',
        theme_color: '#fbe3e0',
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
  },
})
