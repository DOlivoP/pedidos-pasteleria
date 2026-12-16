import { describe, expect, it } from 'vitest'
import type { OrderLine } from '../types/order'
import type { Product } from '../types/product'
import { describeLine, linesTotal } from './lines'
import { draftFromChoice, draftsFromOrder, draftsFromRequest, isOrphan, linesToInput } from './orderLines'

const cake: Product = {
  id: 'p1',
  name: 'Pastel redondo',
  category: 'Pasteles',
  description: '',
  photoId: null,
  basePrice: 0,
  visible: true,
  groups: [
    { id: 'g1', name: 'Tamaño', required: true, multiple: false, setsPrice: true, options: [{ id: 'chico', name: '10 personas', price: 450 }, { id: 'grande', name: '20 personas', price: 900 }] },
    { id: 'g2', name: 'Extras', required: false, multiple: true, setsPrice: false, options: [{ id: 'topper', name: 'Topper', price: 80 }] },
  ],
}

const saved: OrderLine = {
  id: 'l1',
  productId: 'p1',
  productName: 'Pastel redondo',
  quantity: 1,
  unitPrice: 400,
  options: [{ optionId: 'chico', group: 'Tamaño', name: '10 personas', price: 400 }],
}

describe('renglones del formulario', () => {
  it('un renglón guardado viaja solo con su id mientras no cambie', () => {
    const [draft] = draftsFromOrder([saved])
    expect(linesToInput([draft])).toEqual([{ keepLineId: 'l1' }])
    // Abrirlo y guardarlo igual no lo cambia, aunque el producto ya cueste más.
    expect(draftFromChoice(cake, 1, ['chico'], draft)).toBe(draft)
  })

  it('si cambia, se manda completo y se muestra con los precios de hoy', () => {
    const [draft] = draftsFromOrder([saved])
    const changed = draftFromChoice(cake, 2, ['chico', 'topper'], draft)
    expect(changed.key).toBe(draft.key)
    expect(linesToInput([changed])).toEqual([{ productId: 'p1', quantity: 2, optionIds: ['chico', 'topper'] }])
    expect(changed.line.unitPrice).toBe(450 + 80)
    expect(linesTotal([changed.line])).toBe(2 * 530)
  })

  it('de una solicitud arma los renglones con los precios de hoy y marca los productos borrados', () => {
    const copy = { ...saved, id: undefined }
    const [current, orphan] = draftsFromRequest([copy, { ...copy, productId: 'borrado' }], [cake])
    expect(current.line.unitPrice).toBe(450)
    expect(isOrphan(current)).toBe(false)
    expect(orphan.line.unitPrice).toBe(400)
    expect(isOrphan(orphan)).toBe(true)
  })

  it('describe un renglón en una línea', () => {
    expect(describeLine({ ...saved, quantity: 3 })).toBe('3 × Pastel redondo · 10 personas')
    expect(describeLine({ ...saved, options: [] })).toBe('Pastel redondo')
  })

  it('los pedidos de antes de los productos no suman al total', () => {
    expect(linesTotal([{ ...saved, unitPrice: null }, saved])).toBe(400)
  })
})
