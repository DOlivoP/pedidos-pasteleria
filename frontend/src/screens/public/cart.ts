import type { DeliveryMethod } from '../../types/order'
import type { PublicShop } from '../../types/request'
import { addDays, dateKey, startOfDay } from '../../utils/dates'
import { choose } from '../../utils/linePrice'
import { linesTotal } from '../../utils/lines'
import type { LineDraft } from '../../utils/orderLines'
import { phoneDigits } from '../../utils/phone'

/*
  Lo que el cliente va armando en el link: los productos que escogió y sus datos. Vive arriba
  de las vistas para que ir y venir entre la tienda, un producto y los datos no borre nada.
*/

/** Un producto del pedido. Si salió de un modelo del catálogo, guarda cuál. */
export type CartLine = LineDraft & { modelId?: string }

export type Details = {
  name: string
  phone: string
  /** "¿Algo más?": la idea del cliente, colores, letrero… */
  design: string
  /** La foto de referencia, todavía sin subir. */
  photo: Blob | undefined
  day: string
  time: string
  method: 'delivery' | 'pickup'
  address: string
}

export const emptyDetails = (): Details => ({ name: '', phone: '', design: '', photo: undefined, day: '', time: '', method: 'pickup', address: '' })

/** Una solicitud lleva a lo más 20 productos, igual que en la API. */
export const MAX_LINES = 20

/** Lo que le falta a un producto del pedido, en palabras para el cliente. */
export function lineProblem(shop: PublicShop, line: LineDraft): string | undefined {
  const product = shop.products.find((p) => p.id === line.productId)
  if (!product) return 'Este producto ya no está disponible.'
  const missing = choose(product, line.optionIds).missing
  return missing.length > 0 ? `Falta escoger ${missing.map((g) => g.name.toLocaleLowerCase('es-MX')).join(' y ')}.` : undefined
}

/** El mismo cálculo que hace el servidor con la solicitud: los productos más el envío. */
export function estimate(shop: PublicShop, cart: CartLine[], method: DeliveryMethod['method']): number {
  return linesTotal(cart.map((l) => l.line)) + (method === 'delivery' ? shop.deliveryFee : 0)
}

/**
 * La solicitud guarda un solo modelo: el del primer producto que salió del catálogo. Si hay
 * más, quedan anotados en el diseño para que la pastelería sepa cuáles son.
 */
export function requestModel(shop: PublicShop, cart: CartLine[], design: string): { modelId: string | undefined; design: string } {
  const withModel = cart.filter((l) => l.modelId)
  const others = withModel.slice(1).map((l) => {
    const model = shop.catalog.find((m) => m.id === l.modelId)
    return model ? `${l.line.productName} como el modelo "${model.name}".` : ''
  })
  return { modelId: withModel[0]?.modelId, design: [design.trim(), ...others].filter(Boolean).join('\n') }
}

export type DetailErrors = Partial<Record<'name' | 'phone' | 'lines' | 'day' | 'time' | 'address', string>>

/** Lo que falta para mandar la solicitud. Vacío si está todo. */
export function detailErrors(shop: PublicShop, cart: CartLine[], details: Details, today: Date): DetailErrors {
  const found: DetailErrors = {}
  const tomorrow = dateKey(addDays(startOfDay(today), 1))
  if (cart.length === 0) found.lines = 'Escoge al menos un producto.'
  else if (cart.some((l) => lineProblem(shop, l))) found.lines = 'Revisa los productos marcados.'
  if (!details.day) found.day = 'Escoge el día.'
  else if (details.day < tomorrow) found.day = 'Tiene que ser a partir de mañana.'
  if (!details.time) found.time = 'Escoge la hora.'
  if (details.method === 'delivery' && !details.address.trim()) found.address = 'Escribe a dónde lo llevamos.'
  if (!details.name.trim()) found.name = 'Escribe tu nombre.'
  if (phoneDigits(details.phone).length !== 10) found.phone = 'Escribe tu WhatsApp a 10 dígitos.'
  return found
}
