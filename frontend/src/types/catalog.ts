/**
 * Un modelo del catálogo: un trabajo que la pastelería ya hizo, con su foto, el producto
 * que es y las opciones que lleva. Puede dejar grupos sin escoger (el cliente elige el
 * tamaño). El precio no se guarda: se calcula con el producto, así que siempre está al día.
 */
export type CatalogModel = {
  id: string
  name: string
  description: string
  photoId: string
  productId: string
  optionIds: string[]
  /** Si se muestra en el link para clientes. */
  visible: boolean
}

export type CatalogModelInput = Omit<CatalogModel, 'id'>
