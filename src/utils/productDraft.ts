import type { OrderItem, Tier } from '../types/order'
import { newId } from './orders'

/*
  Un producto mientras se llena en un formulario. Guarda los campos de todos
  los tipos a la vez para que cambiar de pastel a cupcakes no borre lo escrito.
*/

export type ProductDraft = {
  key: string
  kind: 'cake' | 'cupcake'
  cakeSize: 'people' | 'individual'
  people: number
  shape: 'round' | 'sheet'
  tiers: Tier[]
  quantity: number
  flavor: string
  filling: string
}

export function emptyProduct(): ProductDraft {
  return { key: newId(), kind: 'cake', cakeSize: 'people', people: 20, shape: 'round', tiers: [{ flavor: '', filling: '' }], quantity: 12, flavor: '', filling: '' }
}

export function toDraft(product: OrderItem): ProductDraft {
  const base = emptyProduct()
  switch (product.kind) {
    case 'cake':
      return { ...base, people: product.people, shape: product.shape, tiers: product.tiers.map((t) => ({ ...t })) }
    case 'individual':
      return { ...base, cakeSize: 'individual', quantity: product.quantity, flavor: product.flavor, filling: product.filling }
    case 'cupcake':
      return { ...base, kind: 'cupcake', quantity: product.quantity, flavor: product.flavor, filling: product.filling }
  }
}

export function fromDraft(d: ProductDraft): OrderItem {
  const flavor = d.flavor.trim()
  const filling = d.filling.trim()
  if (d.kind === 'cupcake') return { kind: 'cupcake', quantity: d.quantity, flavor, filling }
  if (d.cakeSize === 'individual') return { kind: 'individual', quantity: d.quantity, flavor, filling }
  return { kind: 'cake', people: d.people, shape: d.shape, tiers: d.tiers.map((t) => ({ flavor: t.flavor.trim(), filling: t.filling.trim() })) }
}
