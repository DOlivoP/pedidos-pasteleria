import type { LineInput, OrderLine, OrderLineInput } from '../types/order'
import type { OptionGroup, Product } from '../types/product'
import type { RequestLine } from '../types/request'
import { choose } from './linePrice'

/*
  Los renglones mientras se arma o se edita un pedido. Cada uno guarda lo que se manda a la API
  (producto, cantidad y opciones) y lo que se muestra en pantalla (`line`).
*/

export type LineDraft = {
  /** Para la lista de React; no viaja a la API. */
  key: string
  /** Un renglón del pedido que no ha cambiado: se manda solo su id y conserva sus precios. */
  keepLineId?: string
  /** null si el producto ya se borró: ese renglón solo se puede quitar. */
  productId: string | null
  quantity: number
  optionIds: string[]
  /** Lo que se ve: la copia guardada o la armada con el producto de hoy. */
  line: RequestLine
}

let counter = 0
const newKey = () => `renglon-${++counter}`

/**
 * Cómo queda un renglón con los precios de hoy. Es solo para mostrarlo: el servidor lo vuelve
 * a armar al guardar y es quien decide si es válido.
 */
export function previewLine(product: Product, quantity: number, optionIds: readonly string[]): RequestLine {
  const choice = choose(product, optionIds)
  return {
    productId: product.id,
    productName: product.name,
    quantity,
    unitPrice: choice.unitPrice,
    options: choice.chosen.map(({ group, option }) => ({ optionId: option.id, group: group.name, name: option.name, price: option.price })),
  }
}

/** Los renglones de un pedido guardado. Todos se conservan mientras nadie los cambie. */
export function draftsFromOrder(lines: OrderLine[]): LineDraft[] {
  return lines.map(({ id, ...line }) => ({
    key: newKey(),
    keepLineId: id,
    productId: line.productId,
    quantity: line.quantity,
    optionIds: line.options.map((o) => o.optionId),
    line,
  }))
}

/**
 * Los renglones de una solicitud. Al aceptarla se crea un pedido nuevo, así que se arman con
 * los precios de hoy; si un producto ya no existe se queda la copia, marcada para quitarla.
 */
export function draftsFromRequest(lines: RequestLine[], products: Product[]): LineDraft[] {
  return lines.map((line) => {
    const product = line.productId ? products.find((p) => p.id === line.productId) : undefined
    const optionIds = line.options.map((o) => o.optionId)
    return {
      key: newKey(),
      productId: product ? product.id : null,
      quantity: line.quantity,
      optionIds,
      line: product ? previewLine(product, line.quantity, optionIds) : line,
    }
  })
}

/**
 * Un renglón nuevo o editado. Si es uno guardado y quedó igual, conserva su id y sus precios:
 * abrirlo para revisarlo no debe cambiar lo que se cobró.
 */
export function draftFromChoice(product: Product, quantity: number, optionIds: string[], previous?: LineDraft): LineDraft {
  const unchanged =
    previous?.keepLineId !== undefined &&
    previous.productId === product.id &&
    previous.quantity === quantity &&
    sameIds(previous.optionIds, optionIds)
  if (unchanged) return previous
  return { key: previous?.key ?? newKey(), productId: product.id, quantity, optionIds, line: previewLine(product, quantity, optionIds) }
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id))
}

/** Lo que se manda a la API. Un renglón sin producto se quita antes de llegar aquí. */
export function linesToInput(drafts: LineDraft[]): OrderLineInput[] {
  return drafts.map((d) => (d.keepLineId ? { keepLineId: d.keepLineId } : { productId: d.productId ?? '', quantity: d.quantity, optionIds: d.optionIds }))
}

/** Para un pedido nuevo, donde no hay renglones que conservar. */
export function newLinesToInput(drafts: LineDraft[]): LineInput[] {
  return drafts.map((d) => ({ productId: d.productId ?? '', quantity: d.quantity, optionIds: d.optionIds }))
}

/** Si el renglón ya no se puede guardar así: su producto se borró y no es un renglón conservado. */
export function isOrphan(draft: LineDraft): boolean {
  return draft.productId === null && draft.keepLineId === undefined
}

/** Prende o apaga una opción. En un grupo de una sola opción, escoger otra reemplaza la anterior. */
export function toggleOption(ids: readonly string[], group: OptionGroup, optionId: string): string[] {
  if (ids.includes(optionId)) return ids.filter((id) => id !== optionId)
  const others = group.multiple ? ids : ids.filter((id) => !group.options.some((o) => o.id === id))
  return [...others, optionId]
}
