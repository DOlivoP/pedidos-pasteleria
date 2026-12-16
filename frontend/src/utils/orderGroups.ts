import type { Order } from '../types/order'
import { addDays, capitalize, formatLongDate, isSameDay, startOfDay } from './dates'
import { byDeliveryTime, ordersOnDay } from './orders'

/** Un grupo de la tabla de pedidos, con su título encima. */
export type OrderGroup = {
  key: string
  title: string
  orders: Order[]
  /** Los atrasados se marcan en rojo. */
  alert?: boolean
}

/** Los pedidos de hoy: atrasados, por entregar y entregados. Los grupos vacíos no salen. */
export function todayGroups(orders: Order[], now: Date): OrderGroup[] {
  const todays = ordersOnDay(orders, now)
  const pending = todays.filter((o) => o.status === 'pending')
  const groups: OrderGroup[] = [
    { key: 'overdue', title: 'Atrasados', alert: true, orders: pending.filter((o) => o.deliveryAt < now) },
    { key: 'pending', title: 'Por entregar', orders: pending.filter((o) => o.deliveryAt >= now) },
    { key: 'delivered', title: 'Entregados', orders: todays.filter((o) => o.status === 'delivered') },
  ]
  return groups.filter((g) => g.orders.length > 0)
}

/** Cuántos días mira la pestaña Próximos, sin contar hoy. */
export const UPCOMING_DAYS = 7

/** Los pedidos de los próximos días, uno por grupo: "Mañana, jueves 17", "Viernes 18". */
export function upcomingGroups(orders: Order[], now: Date): OrderGroup[] {
  const tomorrow = addDays(startOfDay(now), 1)
  const end = addDays(tomorrow, UPCOMING_DAYS)
  const upcoming = orders
    .filter((o) => o.status !== 'cancelled' && o.deliveryAt >= tomorrow && o.deliveryAt < end)
    .sort(byDeliveryTime)

  const groups: OrderGroup[] = []
  for (const order of upcoming) {
    const last = groups[groups.length - 1]
    if (last && isSameDay(last.orders[0]!.deliveryAt, order.deliveryAt)) {
      last.orders.push(order)
    } else {
      const day = formatLongDate(order.deliveryAt).replace(/ de \S+$/, '')
      const title = isSameDay(order.deliveryAt, tomorrow) ? `Mañana, ${day}` : capitalize(day)
      groups.push({ key: order.deliveryAt.toDateString(), title, orders: [order] })
    }
  }
  return groups
}
