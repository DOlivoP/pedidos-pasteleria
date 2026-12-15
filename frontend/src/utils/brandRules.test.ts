import { describe, expect, it } from 'vitest'
import { isValidSlug } from './brandRules'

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
