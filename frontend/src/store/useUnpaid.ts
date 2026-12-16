import { useEffect, useState } from 'react'
import type { Order } from '../types/order'
import { getPaymentSummary } from '../utils/payments'
import { useOrders } from './context'

/** Lo que regresó la petición, marcado con el intento que la pidió. */
type Result = { attempt: number; status: 'ready'; ids: string[] } | { attempt: number; status: 'error' }

export type Unpaid = { status: 'loading' } | { status: 'error' } | { status: 'ready'; orders: Order[]; total: number }

/**
 * Lo que falta por cobrar, para la tarjeta del Resumen y la pantalla Por cobrar. Pide la lista al
 * servidor al abrir y después lee cada pedido del almacén. Así, si alguien registra un pago o
 * marca un pedido como entregado, el total baja sin volver a pedir nada.
 */
export function useUnpaid(): { unpaid: Unpaid; retry: () => void } {
  const { fetchUnpaid, getOrder } = useOrders()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result>()

  useEffect(() => {
    let cancelled = false
    fetchUnpaid().then(
      (found) => !cancelled && setResult({ attempt, status: 'ready', ids: found.orders.map((o) => o.id) }),
      () => !cancelled && setResult({ attempt, status: 'error' }),
    )
    return () => {
      cancelled = true
    }
  }, [attempt, fetchUnpaid])

  const retry = () => setAttempt((n) => n + 1)
  if (result?.attempt !== attempt) return { unpaid: { status: 'loading' }, retry }
  if (result.status === 'error') return { unpaid: { status: 'error' }, retry }

  const orders = result.ids
    .map(getOrder)
    .filter((o): o is Order => o !== undefined && o.status === 'pending' && getPaymentSummary(o).remaining > 0)
  const total = orders.reduce((sum, o) => sum + getPaymentSummary(o).remaining, 0)
  return { unpaid: { status: 'ready', orders, total }, retry }
}
