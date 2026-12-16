/*
  Los productos de la pastelería, con la forma de ProductResponse en la API.
  Todos los montos son pesos enteros; en el backend son BigDecimal y en JSON llegan como número.
*/

export type ProductOption = {
  id: string
  name: string
  /** El precio completo de la pieza si el grupo define el precio; si no, lo que suma (puede ser 0). */
  price: number
}

export type OptionGroup = {
  id: string
  /** Como "Tamaño", "Sabor del pan" o "Extras". */
  name: string
  /** Si no se puede guardar un pedido sin escoger una opción. */
  required: boolean
  /** Si se pueden escoger varias opciones. */
  multiple: boolean
  /** Si la opción escogida es el precio completo de la pieza. Solo un grupo por producto. */
  setsPrice: boolean
  options: ProductOption[]
}

export type Product = {
  id: string
  name: string
  /** Para agrupar la lista, como "Pasteles". Puede ir vacía. */
  category: string
  /** La ven los clientes en el link. */
  description: string
  photoId: string | null
  /** El precio de una pieza cuando ningún grupo define el precio. */
  basePrice: number
  /** Si sale en el link para clientes. */
  visible: boolean
  groups: OptionGroup[]
}

/** Lo que se manda al guardar. Los grupos y opciones que ya existían llevan su id para conservarlo. */
export type OptionInput = Omit<ProductOption, 'id'> & { id?: string }
export type OptionGroupInput = Omit<OptionGroup, 'id' | 'options'> & { id?: string; options: OptionInput[] }
export type ProductInput = Omit<Product, 'id' | 'groups'> & { groups: OptionGroupInput[] }
