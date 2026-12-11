import { describe, expect, it } from 'vitest'
import { parseEmail } from './email'

describe('parseEmail', () => {
  it('quita espacios y pasa el correo a minúsculas', () => {
    expect(parseEmail('  Ana@Ejemplo.com ')).toBe('ana@ejemplo.com')
  })

  it('rechaza un correo incompleto', () => {
    expect(parseEmail('ana@ejemplo')).toBeNull()
  })

  it('rechaza un teléfono o texto suelto', () => {
    expect(parseEmail('55 1234 5678')).toBeNull()
    expect(parseEmail('ana')).toBeNull()
  })

  it('rechaza un correo demasiado largo', () => {
    expect(parseEmail(`${'a'.repeat(250)}@ej.com`)).toBeNull()
  })
})
