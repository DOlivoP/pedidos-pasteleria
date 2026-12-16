import { describe, expect, it } from 'vitest'
import type { Product } from '../types/product'
import { checkGroup, draftToInput, emptyGroup, productToDraft, type GroupDraft } from './productForm'

const product: Product = {
  id: 'p1',
  name: 'Pastel',
  category: 'Pasteles',
  description: '',
  photoId: 'f1',
  basePrice: 0,
  visible: true,
  groups: [
    {
      id: 'g1',
      name: 'Tamaño',
      required: true,
      multiple: false,
      setsPrice: true,
      options: [{ id: 'o1', name: 'Chico', price: 450 }],
    },
  ],
}

describe('productForm', () => {
  it('ida y vuelta: un producto guardado regresa igual, con sus ids', () => {
    const draft = productToDraft(product)
    expect(draft.photo).toEqual({ kind: 'stored', id: 'f1' })
    expect(draftToInput(draft)).toEqual({
      name: 'Pastel',
      category: 'Pasteles',
      description: '',
      basePrice: 0,
      visible: true,
      groups: [{ id: 'g1', name: 'Tamaño', required: true, multiple: false, setsPrice: true, options: [{ id: 'o1', name: 'Chico', price: 450 }] }],
    })
  })

  it('el precio base no se manda si un grupo define el precio', () => {
    const draft = { ...productToDraft(product), basePrice: '99' }
    expect(draftToInput(draft).basePrice).toBe(0)
    expect(draftToInput({ ...draft, groups: [] }).basePrice).toBe(99)
  })

  it('un grupo nuevo no lleva id: el servidor se lo pone', () => {
    const group = { ...emptyGroup(), name: 'Relleno', options: [{ key: 'k', name: 'Fresa', price: '' }] }
    const [input] = draftToInput({ ...productToDraft(undefined), groups: [group] }).groups
    expect(input.id).toBeUndefined()
    expect(input.options).toEqual([{ id: undefined, name: 'Fresa', price: 0 }])
  })

  describe('checkGroup', () => {
    const group = (changes: Partial<GroupDraft>): GroupDraft => ({ ...emptyGroup(), name: 'Relleno', ...changes })
    const option = (name: string, price = '') => ({ key: name + price, name, price })

    it('quita los renglones vacíos', () => {
      const result = checkGroup(group({ options: [option('Fresa'), option(''), option('Mango', '10')] }))
      expect('group' in result && result.group.options.map((o) => o.name)).toEqual(['Fresa', 'Mango'])
    })

    it('pide nombre, al menos una opción, opciones con nombre y sin repetir', () => {
      expect(checkGroup(group({ name: ' ', options: [option('Fresa')] }))).toEqual({ error: 'Escribe el nombre del grupo.' })
      expect(checkGroup(group({ options: [option('')] }))).toEqual({ error: 'Agrega al menos una opción.' })
      expect(checkGroup(group({ options: [option('', '20')] }))).toEqual({ error: 'Hay una opción con precio pero sin nombre.' })
      expect(checkGroup(group({ options: [option('Fresa'), option('fresa ', '5')] }))).toEqual({ error: 'La opción "Fresa" está repetida.' })
    })
  })
})
