import { brand } from './brand'
import { getPalette, cssVariable, type PaletteColors, type PaletteId } from './palettes'

/**
 * Pinta la página con los colores de la paleta: pone cada color en su variable CSS
 * (--color-canvas, --color-primary...), que son las que leen las clases de Tailwind. También
 * cambia el color de la barra del navegador.
 * Se llama al arrancar, cuando llega la marca de la API y en el link público con la marca de
 * esa pastelería.
 */
export function applyBrand(value: { palette: PaletteId } = brand, root: HTMLElement = document.documentElement): void {
  const { colors } = getPalette(value.palette)
  for (const token of Object.keys(colors) as (keyof PaletteColors)[]) {
    root.style.setProperty(cssVariable(token), colors[token])
  }
  root.ownerDocument.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.canvas)
}
