import type { DecorationLevel } from './prices'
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

export type Tier = {
  flavor: string
  filling: string
}

export type Cake = {
  kind: 'cake'
  people: number
  shape: 'round' | 'sheet'
  tiers: Tier[]
}

export type Cupcake = {
  kind: 'cupcake'
  quantity: number
  flavor: string
  filling: string
}

export type IndividualCake = {
  kind: 'individual'
  quantity: number
  flavor: string
  filling: string
}

/** Una línea del pedido. `kind` dice de qué tipo es (unión discriminada). */
export type OrderItem = Cake | Cupcake | IndividualCake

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
  items: OrderItem[]
  decoration: DecorationLevel
  /** Nombres de los extras elegidos de la lista de precios (topper, letrero…). */
  extras: string[]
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
  items: OrderItem[]
  decoration: DecorationLevel
  extras: string[]
  design: string
  deliveryAt: Date
  delivery: DeliveryMethod
  totalPrice: number
}

/** Al crear un pedido se puede registrar el anticipo en el mismo paso. */
export type CreateOrderInput = OrderInput & {
  deposit: number
  /** Si el pedido sale de una solicitud del link público, cuál. Se marca como aceptada en el mismo paso. */
  requestId?: string
}
