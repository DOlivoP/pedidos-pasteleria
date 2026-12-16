import type { Channel, Order } from '../types/order'
import { describeLines } from './lines'
import { isSameDay } from './dates'
import { getPaymentSummary } from './payments'

export function describeOrder(order: Order): string {
  return describeLines(order.lines)
}

export const CHANNEL_LABELS: Record<Channel, string> = {
  whatsapp: 'WhatsApp',
  facebook: 'Facebook',
  'in-person': 'En persona',
  link: 'el link de pedidos',
}

export function channelSentence(channel: Channel): string {
  return channel === 'in-person' ? 'Lo pidió en persona' : `Llegó por ${CHANNEL_LABELS[channel]}`
}

export function byDeliveryTime(a: Order, b: Order): number {
  return a.deliveryAt.getTime() - b.deliveryAt.getTime()
}

/** Pedidos de un día (sin los cancelados), de la mañana a la noche. */
export function ordersOnDay(orders: Order[], day: Date): Order[] {
  return orders.filter((o) => o.status !== 'cancelled' && isSameDay(o.deliveryAt, day)).sort(byDeliveryTime)
}

export function remainingTotal(orders: Order[]): number {
  return orders.reduce((sum, o) => sum + getPaymentSummary(o).remaining, 0)
}

export function pluralOrders(count: number): string {
  return count === 1 ? '1 pedido' : `${count} pedidos`
}

export function newId(): string {
  // crypto.randomUUID no existe si la app se abre por http desde otra compu de la red.
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

/** Quita acentos y mayúsculas para comparar: "Ríos" → "rios". */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-MX')
}
