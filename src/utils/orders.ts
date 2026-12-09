import type { Channel, Order, Product } from '../types/order'
import { isSameDay } from './dates'
import { getPaymentSummary } from './payments'

function withFilling(flavor: string, filling: string): string {
  return filling.trim() ? `${flavor} con ${filling.toLocaleLowerCase('es-MX')}` : flavor
}

/** "Pastel para 20 · redondo · 2 pisos", "12 cupcakes · chocolate con cajeta" */
export function describeProduct(product: Product): string {
  switch (product.kind) {
    case 'cake': {
      const floors = product.tiers.length
      const shape = product.shape === 'round' ? 'redondo' : 'plancha'
      return `Pastel para ${product.people} · ${shape} · ${floors} ${floors === 1 ? 'piso' : 'pisos'}`
    }
    case 'cupcake':
      return `${product.quantity} ${product.quantity === 1 ? 'cupcake' : 'cupcakes'} · ${withFilling(product.flavor, product.filling).toLocaleLowerCase('es-MX')}`
    case 'individual':
      return `${product.quantity} ${product.quantity === 1 ? 'pastel individual' : 'pasteles individuales'} · ${withFilling(product.flavor, product.filling).toLocaleLowerCase('es-MX')}`
  }
}

export function describeOrder(order: Order): string {
  return order.products.map(describeProduct).join(' + ')
}

/** Sabor con relleno, con mayúscula: "Vainilla con fresa". */
export function flavorLabel(flavor: string, filling: string): string {
  return withFilling(flavor, filling)
}

/** "Piso 1, abajo", "Piso 2, en medio", "Piso 3, arriba" */
export function tierLabel(index: number, total: number): string {
  if (total === 1) return 'Sabor'
  if (index === 0) return 'Piso 1, abajo'
  if (index === total - 1) return `Piso ${index + 1}, arriba`
  return `Piso ${index + 1}, en medio`
}

export const CHANNEL_LABELS: Record<Channel, string> = {
  whatsapp: 'WhatsApp',
  facebook: 'Facebook',
  'in-person': 'En persona',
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
