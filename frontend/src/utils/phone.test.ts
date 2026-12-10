import { describe, expect, it } from 'vitest'
import { formatPhone, callUrl, whatsappUrl } from './phone'

describe('ligas de teléfono', () => {
  it('llama solo con los dígitos', () => {
    expect(callUrl('55 1234-5678')).toBe('tel:5512345678')
    expect(callUrl('')).toBeUndefined()
  })

  it('agrega la clave de México a un número de 10 dígitos', () => {
    expect(whatsappUrl('55 1234 5678')).toBe('https://wa.me/525512345678')
  })

  it('respeta un número que ya trae clave de país', () => {
    expect(whatsappUrl('+1 415 555 0172')).toBe('https://wa.me/14155550172')
  })

  it('no arma la liga con un número incompleto', () => {
    expect(whatsappUrl('5512')).toBeUndefined()
  })
})

describe('formatPhone', () => {
  it('separa un número de 10 dígitos y deja los demás como están', () => {
    expect(formatPhone('5598765432')).toBe('55 9876 5432')
    expect(formatPhone(' +1 555 0100 ')).toBe('+1 555 0100')
  })
})
