/*
  La razón de contraste entre dos colores, según WCAG 2.1. La usan las pruebas de las paletas
  para comprobar que todo el texto pasa el nivel AA.
*/

/** Pasa un canal de 0-255 a su valor lineal, deshaciendo la curva con la que se guardan los colores (sRGB). */
function channel(value: number): number {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** Qué tan claro se ve un color "#rrggbb", de 0 (negro) a 1 (blanco). El verde pesa más porque el ojo lo ve más claro. */
export function luminance(color: string): number {
  const rgb = parseInt(color.slice(1), 16)
  return 0.2126 * channel((rgb >> 16) & 0xff) + 0.7152 * channel((rgb >> 8) & 0xff) + 0.0722 * channel(rgb & 0xff)
}

/** De 1 (el mismo color) a 21 (negro y blanco). No importa el orden de los colores. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}
