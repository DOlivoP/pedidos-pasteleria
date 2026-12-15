import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'
import { brand } from './src/config/brand.ts'
import { getPalette } from './src/config/palettes.ts'

// Genera los íconos de la app (Android, iPhone y la pestaña del navegador)
// a partir de public/logo-app.svg. Se corren con: npm run iconos
// favicon.svg es una copia de logo-app.svg: si cambias uno, copia el otro.
// El fondo es el color principal de la paleta por defecto; el SVG lo tiene escrito a mano, así que hay que cambiarlo en los dos lugares.
const background = getPalette(brand.palette).colors.primary
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background } },
  },
  images: ['public/logo-app.svg'],
})
