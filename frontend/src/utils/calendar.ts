import { useEffect, useMemo } from 'react'
import { useOrders } from '../store/context'
import { addDays, dateKey, daysSinceMonday, parseDateKey } from './dates'

/** Las semanas del mes, de lunes a domingo, con huecos (null) antes del día 1 y después del último. */
export function monthWeeks(date: Date): (Date | null)[][] {
  const year = date.getFullYear()
  const month = date.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (Date | null)[] = Array.from({ length: daysSinceMonday(new Date(year, month, 1)) }, () => null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d))
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
}

/** Con cuántos pedidos un día se marca como cargado, en ámbar. */
export const BUSY_DAY = 6
/** Cuántos puntos caben en una celda antes del +. */
export const MAX_DOTS = 4

/**
 * Los puntos de un día en el calendario de computadora: uno por pedido, hasta cuatro, y un +
 * si hay más. Así el número del día no se confunde con la cantidad de pedidos.
 */
export function dayDots(count: number): { dots: number; more: boolean; busy: boolean } {
  return { dots: Math.min(count, MAX_DOTS), more: count > MAX_DOTS, busy: count >= BUSY_DAY }
}

/**
 * Los pedidos del mes del día elegido, con una semana de más de cada lado por la vista de una
 * semana del celular. Si el mes está fuera de lo que se cargó al abrir (más de 90 días atrás),
 * se le pide al servidor. Regresa también cuántos pedidos hay cada día, sin los cancelados.
 */
export function useMonthOrders(selected: Date) {
  const { orders, status: initialStatus, retry: retryInitial, ensureRange, rangeStatus } = useOrders()
  const monthKey = dateKey(new Date(selected.getFullYear(), selected.getMonth(), 1))
  const visible = useMemo(() => {
    const first = parseDateKey(monthKey)!
    return { from: addDays(first, -7), to: addDays(new Date(first.getFullYear(), first.getMonth() + 1, 1), 7) }
  }, [monthKey])
  useEffect(() => {
    if (initialStatus === 'ready') ensureRange(visible)
  }, [initialStatus, visible, ensureRange])

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const o of orders) {
      if (o.status === 'cancelled') continue
      const key = dateKey(o.deliveryAt)
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [orders])

  return {
    orders,
    counts,
    status: initialStatus === 'ready' ? rangeStatus(visible) : initialStatus,
    retry: initialStatus === 'ready' ? () => ensureRange(visible) : retryInitial,
  }
}
