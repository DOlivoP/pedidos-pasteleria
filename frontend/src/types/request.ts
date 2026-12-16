import type { PaletteId } from '../config/palettes'
import type { CatalogModel } from './catalog'
import type { Customer, DeliveryMethod, LineInput, OrderLine } from './order'
import type { Product } from './product'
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
  /** Los renglones con la copia del producto, como en un pedido pero sin id. */
  lines: RequestLine[]
  design: string
  deliveryAt: Date
  delivery: DeliveryMethod
  /** En pesos. Lo calcula el servidor con los productos y el envío; es lo que vio el cliente. */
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

export type RequestLine = Omit<OrderLine, 'id'>

/** Lo que manda el formulario público. El servidor pone el id, los precios y el estado. */
export type OrderRequestInput = Pick<OrderRequest, 'customer' | 'design' | 'deliveryAt' | 'delivery' | 'modelId' | 'referencePhotoId'> & {
  lines: LineInput[]
}

/** Lo que el formulario público necesita saber de la pastelería. */
export type PublicShop = {
  slug: string
  name: string
  /** La paleta y el logo de la pastelería, para pintar el link con su marca. */
  palette: PaletteId
  logoPhotoId: string | null
  /** Los productos visibles, con sus grupos y precios. */
  products: Product[]
  /** Solo los modelos visibles, en el orden del catálogo. */
  catalog: CatalogModel[]
  /** Lo que cuesta el envío a domicilio. */
  deliveryFee: number
}
