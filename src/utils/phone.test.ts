import { describe, expect, it } from 'vitest'
import { callUrl, whatsappUrl } from './phone'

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
