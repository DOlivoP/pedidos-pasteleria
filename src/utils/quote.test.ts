import { describe, expect, it } from 'vitest'
import { createDefaultPriceList } from '../services/mock/priceList'
import type { OrderItem } from '../types/order'
import { findOption, quoteOrder, type QuoteInput } from './quote'

const prices = createDefaultPriceList()

function input(items: OrderItem[], overrides: Partial<QuoteInput> = {}): QuoteInput {
  return { items, decoration: 'simple', extras: [], delivery: { method: 'pickup' }, ...overrides }
}

describe('quoteOrder', () => {
  it('cobra el pastel por persona según la forma', () => {
    const round = quoteOrder(input([{ kind: 'cake', people: 20, shape: 'round', tiers: [{ flavor: 'Vainilla', filling: 'Fresa' }] }]), prices)
    expect(round.total).toBe(20 * 45)
    const sheet = quoteOrder(input([{ kind: 'cake', people: 20, shape: 'sheet', tiers: [{ flavor: 'Vainilla', filling: 'Fresa' }] }]), prices)
    expect(sheet.total).toBe(20 * 40)
  })

  it('suma el cargo de sabor y relleno por persona', () => {
    const quote = quoteOrder(input([{ kind: 'cake', people: 20, shape: 'round', tiers: [{ flavor: 'tres LECHES', filling: 'Nutella' }] }]), prices)
    expect(quote.lines.map((l) => l.label)).toEqual(['Pastel redondo para 20', 'Sabor: Tres leches', 'Relleno: Nutella'])
    expect(quote.total).toBe(20 * 45 + 20 * 8 + 20 * 8)
  })

  it('reparte las personas entre los pisos para el cargo de sabor', () => {
    const quote = quoteOrder(
      input([{ kind: 'cake', people: 40, shape: 'round', tiers: [{ flavor: 'Tres leches', filling: 'Fresa' }, { flavor: 'Vainilla', filling: 'Fresa' }] }]),
      prices,
    )
    // 40 personas, 1 piso extra, y tres leches solo en la mitad del pastel.
    expect(quote.total).toBe(40 * 45 + 250 + 20 * 8)
  })

  it('cobra cupcakes e individuales por pieza', () => {
    const quote = quoteOrder(
      input([
        { kind: 'cupcake', quantity: 24, flavor: 'Chocolate', filling: 'Cajeta' },
        { kind: 'individual', quantity: 6, flavor: 'Red velvet', filling: '' },
      ]),
      prices,
    )
    expect(quote.total).toBe(24 * 30 + 6 * 60 + 6 * 5)
  })

  it('suma decoración, extras y envío', () => {
    const quote = quoteOrder(
      input([{ kind: 'cupcake', quantity: 12, flavor: '', filling: '' }], {
        decoration: 'medium',
        extras: ['Topper', 'Velas'],
        delivery: { method: 'delivery', address: 'Calle 1' },
      }),
      prices,
    )
    expect(quote.total).toBe(12 * 30 + 200 + 80 + 30 + 80)
  })

  it('no cobra un sabor o extra que no está en la lista', () => {
    const quote = quoteOrder(input([{ kind: 'cupcake', quantity: 10, flavor: 'Pistache', filling: '' }], { extras: ['Piñata'] }), prices)
    expect(quote.total).toBe(10 * 30)
  })
})

describe('findOption', () => {
  it('encuentra el nombre sin importar acentos ni mayúsculas', () => {
    expect(findOption([{ name: 'Limón', extraPerPortion: 2 }], ' limon ')?.extraPerPortion).toBe(2)
    expect(findOption([{ name: 'Limón', extraPerPortion: 2 }], '')).toBeUndefined()
  })
})
