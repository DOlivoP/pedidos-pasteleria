import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { errorMessage, ServiceError } from '../services/errors'
import * as ordersService from '../services/ordersService'
import type { CreateOrderInput, Order, OrderStatus } from '../types/order'
import { OrdersContext, type LoadStatus, type Notice, type OrdersStore } from './context'

/*
  Guarda en memoria los pedidos que regresa ordersService y los comparte con
  todas las pantallas. Los cambios se mandan al servicio y, cuando responde,
  se reemplaza el pedido con la versión que regresó (la del "servidor").
*/

const NO_IDS: ReadonlySet<string> = new Set()

const STATUS_MESSAGES: Record<OrderStatus, string> = {
  pending: 'Pedido pendiente otra vez',
  delivered: 'Pedido entregado',
  cancelled: 'Pedido cancelado',
}

function upsert(list: Order[], order: Order): Order[] {
  return list.some((o) => o.id === order.id) ? list.map((o) => (o.id === order.id ? order : o)) : [...list, order]
}

function isUnauthorized(error: unknown): error is ServiceError {
  return error instanceof ServiceError && error.code === 'unauthorized'
}

export function OrdersProvider({ children, onUnauthorized }: { children: ReactNode; onUnauthorized: (message: string) => void }) {
  const [orders, setOrders] = useState<Order[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [attempt, setAttempt] = useState(0)
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(NO_IDS)
  const [notice, setNotice] = useState<Notice>()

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
        if (cancelled) return
        if (isUnauthorized(error)) onUnauthorized(error.message)
        else setStatus('error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt, onUnauthorized])

  const markSaving = useCallback((id: string, saving: boolean) => {
    setSavingIds((current) => {
      const next = new Set(current)
      if (saving) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  const showNotice = useCallback((kind: Notice['kind'], message: string) => {
    setNotice({ kind, message, id: Date.now() })
  }, [])

  /**
   * Corre un cambio: marca el pedido como "guardando" y, al terminar, actualiza
   * la lista y muestra el aviso de éxito, o el de error si falló.
   */
  const run = useCallback(
    async (id: string | undefined, success: string, action: () => Promise<Order>): Promise<Order | undefined> => {
      if (id) markSaving(id, true)
      try {
        const saved = await action()
        setOrders((list) => upsert(list, saved))
        showNotice('success', success)
        return saved
      } catch (error) {
        console.error('No se pudo guardar', error)
        // Si la sesión ya no sirve, se regresa a la entrada en lugar de mostrar un error que no se puede arreglar aquí.
        if (isUnauthorized(error)) {
          onUnauthorized(error.message)
          return undefined
        }
        showNotice('error', errorMessage(error, 'No se pudo guardar el último cambio. Intenta otra vez.'))
        return undefined
      } finally {
        if (id) markSaving(id, false)
      }
    },
    [markSaving, showNotice, onUnauthorized],
  )

  const showError = useCallback(
    (error: unknown, fallback: string) => {
      if (isUnauthorized(error)) onUnauthorized(error.message)
      else showNotice('error', errorMessage(error, fallback))
    },
    [showNotice, onUnauthorized],
  )

  /*
    La foto se sube con el id del pedido, así que va en un segundo paso. Si ese paso falla, el
    pedido ya existe: se regresa igual y el aviso dice que falta la foto, para que no lo vuelvan
    a capturar.
  */
  const createOrder = useCallback(
    async (input: CreateOrderInput, photo?: Blob) => {
      let photoFailed = false
      const saved = await run(undefined, 'Pedido guardado', async () => {
        const order = await ordersService.createOrder(input)
        if (!photo) return order
        try {
          return await ordersService.addOrderPhoto(order.id, photo, 'reference')
        } catch (error) {
          console.error('No se pudo subir la foto del pedido nuevo', error)
          photoFailed = true
          return order
        }
      })
      if (saved && photoFailed) showNotice('error', 'El pedido se guardó, pero la foto no. Agrégala desde aquí.')
      return saved
    },
    [run, showNotice],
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
      notice,
      clearNotice: () => setNotice(undefined),
      showSuccess: (message) => showNotice('success', message),
      showError,
      getOrder: (id) => orders.find((o) => o.id === id),
      createOrder,
      updateOrder: (id, input, version) => run(id, 'Cambios guardados', () => ordersService.updateOrder(id, input, version)),
      addPayment: (id, amount) => run(id, 'Pago registrado', () => ordersService.addPayment(id, amount)),
      setStatus: (id, newStatus) => run(id, STATUS_MESSAGES[newStatus], () => ordersService.updateOrderStatus(id, newStatus)),
      addPhoto: (id, blob, kind) => run(id, 'Foto agregada', () => ordersService.addOrderPhoto(id, blob, kind)),
      removePhoto: (id, photoId) => run(id, 'Foto quitada', () => ordersService.removeOrderPhoto(id, photoId)),
    }),
    [orders, status, savingIds, notice, run, showNotice, showError, createOrder],
  )

  return <OrdersContext.Provider value={store}>{children}</OrdersContext.Provider>
}
