import { describe, expect, it } from 'vitest'
import { contrastRatio } from '../utils/contrast'
import { cssVariable, getPalette, isPaletteId, paletteFromLegacyColor, PALETTES } from './palettes'

// WCAG 2.1 nivel AA: 4.5 para texto y 3 para bordes de controles.
const TEXT = 4.5
const CONTROL = 3

describe.each(PALETTES)('paleta $name', ({ colors: c }) => {
  const backgrounds = { canvas: c.canvas, surface: c.surface, muted: c.muted }

  it.each(Object.entries(backgrounds))('el texto se lee sobre %s', (_, bg) => {
    for (const text of [c.ink, c.inkMuted, c.primary, c.primaryInk, c.paid, c.deposit, c.unpaid]) {
      expect(contrastRatio(text, bg), `${text} sobre ${bg}`).toBeGreaterThanOrEqual(TEXT)
    }
  })

  it.each(Object.entries(backgrounds))('los bordes de controles se ven sobre %s', (_, bg) => {
    expect(contrastRatio(c.lineStrong, bg)).toBeGreaterThanOrEqual(CONTROL)
  })

  it('los botones llevan texto blanco legible, también al pasar el dedo', () => {
    expect(contrastRatio('#ffffff', c.primary)).toBeGreaterThanOrEqual(TEXT)
    expect(contrastRatio('#ffffff', c.primaryHover)).toBeGreaterThanOrEqual(TEXT)
  })

  it('los fondos suaves dejan leer su texto', () => {
    expect(contrastRatio(c.primaryInk, c.primarySoft)).toBeGreaterThanOrEqual(TEXT)
    expect(contrastRatio(c.ink, c.highlight)).toBeGreaterThanOrEqual(TEXT)
    expect(contrastRatio(c.paid, c.paidSoft)).toBeGreaterThanOrEqual(TEXT)
    expect(contrastRatio(c.deposit, c.depositSoft)).toBeGreaterThanOrEqual(TEXT)
    expect(contrastRatio(c.unpaid, c.unpaidSoft)).toBeGreaterThanOrEqual(TEXT)
  })
})

describe('palettes', () => {
  it('reconoce solo los ids de las cuatro paletas', () => {
    expect(PALETTES.map((p) => p.id)).toEqual(['fresa', 'pistache', 'mora', 'caramelo'])
    expect(isPaletteId('mora')).toBe(true)
    expect(isPaletteId('limon')).toBe(false)
    expect(getPalette('limon').id).toBe('fresa')
  })

  it('arma el nombre de la variable CSS de cada color', () => {
    expect(cssVariable('primarySoft')).toBe('--color-primary-soft')
    expect(cssVariable('canvas')).toBe('--color-canvas')
  })

  it('pasa los colores de antes a la paleta de su tono, igual que la migración V12', () => {
    expect(paletteFromLegacyColor('#15803D')).toBe('pistache')
    expect(paletteFromLegacyColor('#1d4ed8')).toBe('mora')
    expect(paletteFromLegacyColor('#92400e')).toBe('caramelo')
    expect(paletteFromLegacyColor('#0f766e')).toBe('fresa')
    expect(paletteFromLegacyColor(undefined)).toBe('fresa')
  })
})
