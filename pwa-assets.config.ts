import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Genera los íconos de la app (Android, iPhone y la pestaña del navegador)
// a partir de public/logo-app.svg. Se corre con: npm run iconos
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#fbe3e0' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#fbe3e0' } },
  },
  images: ['public/logo-app.svg'],
})
