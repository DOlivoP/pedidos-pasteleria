import type { OrderItem } from './order'

/**
 * Un modelo del catálogo: un pastel que la pastelería ya hizo, con su foto y lo
 * que lleva. El precio no se guarda: se calcula con la lista de precios, así que
 * siempre está al día.
 */
export type CatalogModel = {
  id: string
  name: string
  description: string
  photoId: string
  items: OrderItem[]
  extras: string[]
  /** Si se muestra en el link para clientes. */
  visible: boolean
}

export type CatalogModelInput = Omit<CatalogModel, 'id'>
