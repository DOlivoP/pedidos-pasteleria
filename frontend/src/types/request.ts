import type { CatalogModel } from './catalog'
import type { Customer, DeliveryMethod, OrderItem } from './order'
import type { DecorationLevel, PriceList } from './prices'
import type { User } from './user'

/*
  Una solicitud es lo que manda un cliente desde el link público.
  No es un pedido todavía: entra al calendario hasta que la pastelería
  la acepta y confirma precio y anticipo.
*/

export type RequestStatus = 'new' | 'accepted' | 'rejected'

export type OrderRequest = {
  id: string
  customer: Pick<Customer, 'name' | 'phone'>
  items: OrderItem[]
  decoration: DecorationLevel
  extras: string[]
  design: string
  deliveryAt: Date
  delivery: DeliveryMethod
  /** En pesos. Lo calcula el servicio con la lista de precios; es lo que vio el cliente. */
  estimatedPrice: number
  status: RequestStatus
  createdAt: Date
  /** Quién la aceptó o rechazó, y cuándo. */
  reviewedBy?: User
  reviewedAt?: Date
  /** El pedido que se creó al aceptarla. */
  orderId?: string
  /** Si el cliente partió de un modelo del catálogo. El nombre lo pone el servidor. */
  modelId?: string
  modelName?: string
  /** La foto que subió el cliente como referencia. */
  referencePhotoId?: string
}

/** Lo que manda el formulario público. El servidor pone el id, el precio y el estado. */
export type OrderRequestInput = Pick<
  OrderRequest,
  'customer' | 'items' | 'decoration' | 'extras' | 'design' | 'deliveryAt' | 'delivery' | 'modelId' | 'referencePhotoId'
>

/** Lo que el formulario público necesita saber de la pastelería. */
export type PublicShop = {
  slug: string
  name: string
  /** El color y el logo de la pastelería, para pintar el link con su marca. */
  primaryColor: string
  logoPhotoId: string | null
  priceList: PriceList
  /** Solo los modelos visibles, en el orden del catálogo. */
  catalog: CatalogModel[]
}
