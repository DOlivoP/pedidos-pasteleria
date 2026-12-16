import { describe, expect, it } from 'vitest'
import type { Product } from '../../types/product'
import type { PublicShop } from '../../types/request'
import { draftFromChoice } from '../../utils/orderLines'
import { detailErrors, emptyDetails, estimate, lineProblem, requestModel, type CartLine } from './cart'

const cake: Product = {
  id: 'p1',
  name: 'Pastel redondo',
  category: 'Pasteles',
  description: '',
  photoId: null,
  basePrice: 0,
  visible: true,
  groups: [
    { id: 'g1', name: 'Tamaño', required: true, multiple: false, setsPrice: true, options: [{ id: 'chico', name: '10 personas', price: 450 }] },
    { id: 'g2', name: 'Extras', required: false, multiple: true, setsPrice: false, options: [{ id: 'topper', name: 'Topper', price: 80 }] },
  ],
}

const shop: PublicShop = {
  slug: 'dulce',
  name: 'Dulce',
  palette: 'fresa',
  logoPhotoId: null,
  products: [cake],
  catalog: [
    { id: 'm1', name: 'Unicornio', description: '', photoId: 'f1', productId: 'p1', optionIds: ['topper'], visible: true },
    { id: 'm2', name: 'Flores', description: '', photoId: 'f2', productId: 'p1', optionIds: [], visible: true },
  ],
  deliveryFee: 80,
}

const line = (optionIds: string[], modelId?: string): CartLine => ({ ...draftFromChoice(cake, 1, optionIds), modelId })

describe('el pedido del link', () => {
  it('avisa cuando falta escoger el tamaño o el producto ya no está', () => {
    expect(lineProblem(shop, line(['topper']))).toBe('Falta escoger tamaño.')
    expect(lineProblem(shop, line(['chico']))).toBeUndefined()
    expect(lineProblem({ ...shop, products: [] }, line(['chico']))).toBe('Este producto ya no está disponible.')
  })

  it('suma el envío solo a domicilio', () => {
    const cart = [line(['chico', 'topper'])]
    expect(estimate(shop, cart, 'pickup')).toBe(530)
    expect(estimate(shop, cart, 'delivery')).toBe(610)
  })

  it('guarda el primer modelo y anota los demás en el diseño', () => {
    const cart = [line(['chico']), line(['chico'], 'm1'), line(['chico'], 'm2')]
    expect(requestModel(shop, cart, ' Que diga Feliz día ')).toEqual({
      modelId: 'm1',
      design: 'Que diga Feliz día\nPastel redondo como el modelo "Flores".',
    })
    expect(requestModel(shop, [line(['chico'])], '')).toEqual({ modelId: undefined, design: '' })
  })

  it('pide todo lo que falta antes de mandar', () => {
    const today = new Date(2026, 11, 15)
    expect(Object.keys(detailErrors(shop, [], emptyDetails(), today)).sort()).toEqual(['day', 'lines', 'name', 'phone', 'time'])
    const ready = { ...emptyDetails(), name: 'Mariana', phone: '55 4821 3390', day: '2026-12-16', time: '16:00', method: 'delivery' as const }
    expect(detailErrors(shop, [line(['chico'])], ready, today)).toEqual({ address: 'Escribe a dónde lo llevamos.' })
    expect(detailErrors(shop, [line(['chico'])], { ...ready, day: '2026-12-15', address: 'Pinos 214' }, today)).toEqual({ day: 'Tiene que ser a partir de mañana.' })
    expect(detailErrors(shop, [line([])], { ...ready, address: 'Pinos 214' }, today)).toEqual({ lines: 'Revisa los productos marcados.' })
  })
})
