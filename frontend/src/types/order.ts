import type { User } from './user'

/*
  Tipos de los pedidos tal como los usa la app.
  Están pensados como los DTOs que regresará la API: cuando llegue el backend,
  el JSON trae las fechas como texto ISO y los servicios las convierten a Date
  (ver src/services/dto.ts).
*/

/** Por dónde llegó el pedido. `link` es el formulario público para clientes. */
export type Channel = 'whatsapp' | 'facebook' | 'in-person' | 'link'

export type Customer = {
  name: string
  phone: string
  channel: Channel
}

/** Una opción escogida, copiada del producto: si después cambia de nombre o precio, el pedido no cambia. */
export type LineOption = {
  /** La opción del producto de la que salió. Puede ya no existir. */
  optionId: string
  group: string
  name: string
  price: number
}

/**
 * Un renglón del pedido: un producto con sus opciones y cuántas piezas. Guarda una copia del
 * nombre y de los precios de cuando se pidió (decisión 30).
 */
export type OrderLine = {
  id: string
  /** null si el producto ya se borró. */
  productId: string | null
  productName: string
  quantity: number
  /** El precio de una pieza con sus opciones. null en los pedidos de antes de los productos. */
  unitPrice: number | null
  options: LineOption[]
}

/** Un renglón nuevo o cambiado. El servidor pone el nombre y los precios actuales del producto. */
export type LineInput = {
  productId: string
  quantity: number
  optionIds: string[]
}

/** Al editar un pedido, un renglón que no cambió viaja solo con su id y conserva sus precios. */
export type KeptLine = { keepLineId: string }

export type OrderLineInput = LineInput | KeptLine

export type HomeDelivery = {
  method: 'delivery'
  address: string
}

export type Pickup = {
  method: 'pickup'
}

export type DeliveryMethod = HomeDelivery | Pickup

export type Payment = {
  id: string
  /** En pesos. En el backend será BigDecimal; en JSON llega como número. */
  amount: number
  paidAt: Date
  receivedBy: User
}

/** Una foto del pedido: la referencia de cómo lo quieren o el pastel ya terminado. */
export type OrderPhoto = {
  id: string
  kind: 'reference' | 'finished'
}

export type OrderStatus = 'pending' | 'delivered' | 'cancelled'

export type Order = {
  id: string
  customer: Customer
  lines: OrderLine[]
  design: string
  deliveryAt: Date
  delivery: DeliveryMethod
  /** En pesos. Es el precio acordado: puede ser distinto del sugerido por el cotizador. */
  totalPrice: number
  payments: Payment[]
  /** Se agregan y quitan aparte, como los pagos (no vienen en OrderInput). */
  photos: OrderPhoto[]
  status: OrderStatus
  createdBy: User
  createdAt: Date
  /**
   * Sube cada vez que el pedido cambia. Al editar se manda la que se tenía: si ya no es la
   * del servidor, alguien más lo cambió mientras tanto y la edición se rechaza.
   */
  version: number
}

/**
 * Lo que la app manda para crear o editar un pedido.
 * El servidor pone el id, el estado, quién lo registró y cuándo.
 */
export type OrderInput = {
  customer: Customer
  lines: OrderLineInput[]
  design: string
  deliveryAt: Date
  delivery: DeliveryMethod
  totalPrice: number
}

/** Al crear un pedido se puede registrar el anticipo en el mismo paso. */
export type CreateOrderInput = Omit<OrderInput, 'lines'> & {
  /** Un pedido nuevo no tiene renglones que conservar. */
  lines: LineInput[]
  deposit: number
  /** Si el pedido sale de una solicitud del link público, cuál. Se marca como aceptada en el mismo paso. */
  requestId?: string
}
