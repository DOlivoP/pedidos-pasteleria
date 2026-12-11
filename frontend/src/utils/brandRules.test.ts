import { describe, expect, it } from 'vitest'
import { BRAND_PALETTE, contrastWithWhite, isValidSlug, normalizeColor, readableWithWhite } from './brandRules'

describe('contraste con el blanco', () => {
  it('da 1 y 21 en los extremos', () => {
    expect(contrastWithWhite('#ffffff')).toBeCloseTo(1, 3)
    expect(contrastWithWhite('#000000')).toBeCloseTo(21, 3)
  })

  it('separa el gris de la orilla AA, igual que la API', () => {
    expect(contrastWithWhite('#767676')).toBeCloseTo(4.54, 2)
    expect(readableWithWhite('#767676')).toBe(true)
    expect(readableWithWhite('#777777')).toBe(false)
  })

  it('todos los colores de la paleta se leen con texto blanco', () => {
    for (const { color } of BRAND_PALETTE) expect(readableWithWhite(color), color).toBe(true)
  })
})

describe('normalizeColor', () => {
  it('pasa a minúsculas y rechaza lo que no es "#rrggbb"', () => {
    expect(normalizeColor(' #0F766E ')).toBe('#0f766e')
    expect(normalizeColor('#fff')).toBeUndefined()
    expect(normalizeColor('rosa')).toBeUndefined()
  })
})

describe('isValidSlug', () => {
  it('acepta minúsculas, números y guiones entre palabras', () => {
    expect(isValidSlug('dona-lupe')).toBe(true)
    expect(isValidSlug('pasteles2')).toBe(true)
  })

  it('rechaza mayúsculas, acentos, espacios y guiones sueltos', () => {
    for (const slug of ['Dona', 'doña', 'dona lupe', '-dona', 'dona-', 'dona--lupe', '', 'a'.repeat(51)]) {
      expect(isValidSlug(slug), slug).toBe(false)
    }
  })
})
