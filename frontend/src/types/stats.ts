import type { Channel } from './order'

/*
  El Resumen, igual que StatsResponse de la API (GET /api/stats). Las fechas llegan como
  "2026-12-14" y el servicio las convierte a Date.
*/

/** De lunes a domingo en el caso de la semana. */
export type StatsPeriod = 'day' | 'week' | 'month' | 'year'

/** Un número del periodo junto al del periodo anterior. */
export type StatsTotals = {
  /** Pedidos o pagos. */
  count: number
  amount: number
  previousCount: number
  previousAmount: number
  /** Cuánto cambió el monto, redondeado. null si el periodo anterior fue cero. */
  changePercent: number | null
}

/** La venta de un día, o de un mes en la gráfica del año (date es entonces el día 1). */
export type SeriesPoint = { date: Date; orders: number; amount: number }

export type ProductRow = { name: string; pieces: number; amount: number }

export type ChannelRow = { channel: Channel; orders: number; amount: number }

export type CustomerRow = { name: string; phone: string; orders: number; amount: number }

export type TeamRow = {
  name: string
  ordersCreated: number
  amountCreated: number
  paymentsReceived: number
  amountReceived: number
}

/** La opción más pedida de un grupo: "Sabor del pan: Chocolate", en 41 de cada 100 piezas. */
export type FavoriteOption = { group: string; option: string; pieces: number; percent: number }

/** Lo favorito del producto que aparece en más pedidos. Los grupos van en el orden del pedido. */
export type Favorites = { productName: string; pieces: number; options: FavoriteOption[] }

/** Las solicitudes del link que llegaron en el periodo y en qué quedaron. */
export type RequestCounts = { received: number; accepted: number; rejected: number; pending: number }

/** Cuántos clientes compraron y cuántos ya habían comprado antes del periodo. */
export type CustomerCounts = { buyers: number; newCustomers: number; repeaters: number }

export type Stats = {
  period: StatsPeriod
  /** El primer día del periodo. */
  from: Date
  /** El último día del periodo, incluido. */
  to: Date
  /** Los pedidos no cancelados que se entregan en el periodo. */
  sales: StatsTotals
  /** Los pagos que se recibieron en el periodo, de cualquier pedido. */
  collected: StatsTotals
  /**
   * Las barras de la gráfica: un día por barra en la semana y el mes, un mes por barra en el año,
   * con ceros donde no hubo nada. Suman lo mismo que sales. En el periodo de un día va vacía.
   */
  series: SeriesPoint[]
  /** Los 5 con más piezas. */
  topProducts: ProductRow[]
  /** Los cuatro canales siempre, aunque alguno esté en cero. */
  channels: ChannelRow[]
  /** Los 5 que más gastaron. */
  topCustomers: CustomerRow[]
  /** Ordenado por nombre. */
  team: TeamRow[]
  /** null si no hubo ventas. */
  favorites: Favorites | null
  requests: RequestCounts
  customers: CustomerCounts
}
