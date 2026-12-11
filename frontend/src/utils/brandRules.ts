/*
  Las reglas de la marca: el contraste del color y el formato del link.
  Son las mismas que revisa la API (BrandColors.java y Slugs.java); aquí sirven para avisar
  antes de guardar y para el modo muestra.
*/

/** Con texto blanco encima, WCAG pide 4.5:1 o más para nivel AA. */
export const MIN_CONTRAST = 4.5

/** Igual que Slugs.MAX_LENGTH en la API. */
export const MAX_SLUG_LENGTH = 50

/** Colores probados: todos pasan AA con texto blanco. Hay una prueba que lo revisa. */
export const BRAND_PALETTE: { color: string; name: string }[] = [
  { color: '#0f766e', name: 'Verde azulado' },
  { color: '#15803d', name: 'Verde' },
  { color: '#1d4ed8', name: 'Azul' },
  { color: '#6d28d9', name: 'Morado' },
  { color: '#be185d', name: 'Rosa' },
  { color: '#9f1239', name: 'Vino' },
  { color: '#c2410c', name: 'Naranja' },
  { color: '#92400e', name: 'Café' },
]

/** "#0F766E" queda "#0f766e". Regresa undefined si no es un color "#rrggbb". */
export function normalizeColor(color: string): string | undefined {
  const value = color.trim()
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : undefined
}

/** Pasa un canal de 0-255 a su valor lineal, deshaciendo la curva con la que se guardan los colores (sRGB). */
function channel(value: number): number {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** Qué tan claro se ve el color, de 0 (negro) a 1 (blanco). El verde pesa más porque el ojo lo ve más claro. */
function luminance(color: string): number {
  const rgb = parseInt(color.slice(1), 16)
  return 0.2126 * channel((rgb >> 16) & 0xff) + 0.7152 * channel((rgb >> 8) & 0xff) + 0.0722 * channel(rgb & 0xff)
}

/** La razón de contraste contra el blanco, de 1 a 21. */
export function contrastWithWhite(color: string): number {
  return 1.05 / (luminance(color) + 0.05)
}

export function readableWithWhite(color: string): boolean {
  return contrastWithWhite(color) >= MIN_CONTRAST
}

/** Minúsculas sin acentos, números y guiones sueltos entre palabras. */
export function isValidSlug(slug: string): boolean {
  return slug.length <= MAX_SLUG_LENGTH && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
}
