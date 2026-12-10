import { describe, expect, it } from 'vitest'
import { formatContact, parseContact } from './contact'

describe('parseContact', () => {
  it('reconoce un correo y lo pasa a minúsculas', () => {
    expect(parseContact('  Ana@Ejemplo.com ')).toEqual({ kind: 'email', value: 'ana@ejemplo.com' })
  })

  it('rechaza un correo incompleto', () => {
    expect(parseContact('ana@ejemplo')).toBeNull()
  })

  it('reconoce un teléfono de 10 dígitos con espacios o guiones', () => {
    expect(parseContact('55 1234-5678')).toEqual({ kind: 'phone', value: '5512345678' })
  })

  it('quita la clave de México', () => {
    expect(parseContact('+52 55 1234 5678')).toEqual({ kind: 'phone', value: '5512345678' })
  })

  it('rechaza números cortos o texto suelto', () => {
    expect(parseContact('5512')).toBeNull()
    expect(parseContact('ana')).toBeNull()
  })
})

describe('formatContact', () => {
  it('agrupa el teléfono para leerlo fácil', () => {
    expect(formatContact({ kind: 'phone', value: '5512345678' })).toBe('55 1234 5678')
  })
})
