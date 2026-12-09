import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'
import { brand } from './src/config/brand.ts'

// Genera los íconos de la app (Android, iPhone y la pestaña del navegador)
// a partir de public/logo-app.svg. Se corren con: npm run iconos
// favicon.svg es una copia de logo-app.svg: si cambias uno, copia el otro.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: brand.themeColor } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: brand.themeColor } },
  },
  images: ['public/logo-app.svg'],
})
