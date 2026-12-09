import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { errorMessage } from '../services/errors'
import * as ordersService from '../services/ordersService'
import type { Order } from '../types/order'
import { OrdersContext, type LoadStatus, type OrdersStore } from './context'

/*
  Guarda en memoria los pedidos que regresa ordersService y los comparte con
  todas las pantallas. Los cambios se mandan al servicio y, cuando responde,
  se reemplaza el pedido con la versión que regresó (la del "servidor").
*/

const NO_IDS: ReadonlySet<string> = new Set()

function upsert(list: Order[], order: Order): Order[] {
  return list.some((o) => o.id === order.id) ? list.map((o) => (o.id === order.id ? order : o)) : [...list, order]
}

export function OrdersProvider({ children }: { children: ReactNode }) {
  const [orders, setOrders] = useState<Order[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [attempt, setAttempt] = useState(0)
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(NO_IDS)
  const [writeError, setWriteError] = useState<string>()

  useEffect(() => {
    let cancelled = false
    ordersService.getOrders().then(
      (list) => {
        if (cancelled) return
        setOrders(list)
        setStatus('ready')
      },
      (error) => {
        console.error('No se pudieron cargar los pedidos', error)
        if (!cancelled) setStatus('error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const markSaving = useCallback((id: string, saving: boolean) => {
    setSavingIds((current) => {
      const next = new Set(current)
      if (saving) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  /** Corre un cambio: marca el pedido como "guardando", y al terminar actualiza la lista o avisa del error. */
  const run = useCallback(
    async (id: string | undefined, action: () => Promise<Order>): Promise<Order | undefined> => {
      if (id) markSaving(id, true)
      try {
        const saved = await action()
        setOrders((list) => upsert(list, saved))
        setWriteError(undefined)
        return saved
      } catch (error) {
        console.error('No se pudo guardar', error)
        setWriteError(errorMessage(error, 'No se pudo guardar el último cambio. Intenta otra vez.'))
        return undefined
      } finally {
        if (id) markSaving(id, false)
      }
    },
    [markSaving],
  )

  const store = useMemo<OrdersStore>(
    () => ({
      status,
      retry: () => {
        setStatus('loading')
        setAttempt((n) => n + 1)
      },
      orders,
      savingIds,
      writeError,
      clearWriteError: () => setWriteError(undefined),
      getOrder: (id) => orders.find((o) => o.id === id),
      createOrder: (input) => run(undefined, () => ordersService.createOrder(input)),
      updateOrder: (id, input) => run(id, () => ordersService.updateOrder(id, input)),
      addPayment: (id, amount) => run(id, () => ordersService.addPayment(id, amount)),
      setStatus: (id, newStatus) => run(id, () => ordersService.updateOrderStatus(id, newStatus)),
    }),
    [orders, status, savingIds, writeError, run],
  )

  return <OrdersContext.Provider value={store}>{children}</OrdersContext.Provider>
}
