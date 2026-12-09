/*
  La lista de precios de la pastelería. Todos los montos son pesos enteros;
  en el backend serán BigDecimal y en JSON llegan como número.
*/

/** Un sabor o relleno de la lista, con lo que cuesta de más por porción (persona o pieza). */
export type FlavorOption = {
  name: string
  extraPerPortion: number
}

export type DecorationLevel = 'simple' | 'medium' | 'elaborate'

/** Algo que se agrega al pedido con un precio fijo: topper, letrero, flores naturales… */
export type ExtraOption = {
  name: string
  price: number
}

export type PriceList = {
  /** Precio por persona de un pastel de un piso. */
  cakePerPerson: { round: number; sheet: number }
  /** Cargo por cada piso después del primero. */
  extraTier: number
  /** Precio por pieza. */
  cupcake: number
  individual: number
  flavors: FlavorOption[]
  fillings: FlavorOption[]
  /** Cargo fijo por nivel de decoración. */
  decoration: Record<DecorationLevel, number>
  extras: ExtraOption[]
  /** Envío a domicilio. Recoger en el local no cuesta. */
  delivery: number
}
