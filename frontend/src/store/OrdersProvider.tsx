import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { errorMessage, ServiceError } from '../services/errors'
import * as ordersService from '../services/ordersService'
import type { DateRange } from '../services/ordersService'
import type { CreateOrderInput, Order, OrderStatus } from '../types/order'
import { covers, rangeKey } from '../utils/ranges'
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

function without(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  if (!set.has(key)) return set
  const next = new Set(set)
  next.delete(key)
  return next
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
  // Los rangos que ya están en memoria, y lo que se pidió aparte y no llegó (por clave).
  const [loaded, setLoaded] = useState<DateRange[]>([])
  const [rangeErrors, setRangeErrors] = useState<ReadonlySet<string>>(NO_IDS)
  const [fetches, setFetches] = useState<Readonly<Record<string, LoadStatus | 'missing'>>>({})
  // Lo que ya va en camino. Es un ref y no estado para que dos llamadas seguidas no pidan dos veces.
  const requested = useRef(new Set<string>())
  // Copia de loaded para leerla dentro de ensureRange sin volver a crear la función.
  const loadedRef = useRef<DateRange[]>([])

  useEffect(() => {
    let cancelled = false
    const range = ordersService.initialRange()
    ordersService.getOrdersBetween(range).then(
      (list) => {
        if (cancelled) return
        setOrders(list)
        loadedRef.current = [range]
        setLoaded(loadedRef.current)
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

  const ensureRange = useCallback(
    (range: DateRange) => {
      const key = rangeKey(range)
      if (requested.current.has(key) || covers(loadedRef.current, range)) return
      requested.current.add(key)
      setRangeErrors((current) => without(current, key))
      ordersService.getOrdersBetween(range).then(
        (list) => {
          setOrders((current) => list.reduce(upsert, current))
          loadedRef.current = [...loadedRef.current, range]
          setLoaded(loadedRef.current)
        },
        (error) => {
          console.error('No se pudieron cargar los pedidos de esas fechas', error)
          // Se olvida la petición para que "Intentar de nuevo" la vuelva a mandar.
          requested.current.delete(key)
          if (isUnauthorized(error)) onUnauthorized(error.message)
          else setRangeErrors((current) => new Set(current).add(key))
        },
      )
    },
    [onUnauthorized],
  )

  const fetchOrder = useCallback(
    (id: string) => {
      const key = `pedido:${id}`
      if (requested.current.has(key)) return
      requested.current.add(key)
      setFetches((current) => ({ ...current, [id]: 'loading' }))
      ordersService.getOrder(id).then(
        (order) => {
          setOrders((current) => upsert(current, order))
          setFetches((current) => ({ ...current, [id]: 'ready' }))
        },
        (error) => {
          requested.current.delete(key)
          if (isUnauthorized(error)) onUnauthorized(error.message)
          const missing = error instanceof ServiceError && error.code === 'not-found'
          setFetches((current) => ({ ...current, [id]: missing ? 'missing' : 'error' }))
        },
      )
    },
    [onUnauthorized],
  )

  const searchOrders = useCallback(async (text: string) => {
    const found = await ordersService.searchOrders(text)
    setOrders((current) => found.reduce(upsert, current))
    return found
  }, [])

  const fetchUnpaid = useCallback(async () => {
    const unpaid = await ordersService.getUnpaidOrders()
    setOrders((current) => unpaid.orders.reduce(upsert, current))
    return unpaid
  }, [])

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
      ensureRange,
      rangeStatus: (range) => (covers(loaded, range) ? 'ready' : rangeErrors.has(rangeKey(range)) ? 'error' : 'loading'),
      fetchOrder,
      fetchStatus: (id) => fetches[id] ?? 'loading',
      searchOrders,
      fetchUnpaid,
      createOrder,
      updateOrder: (id, input, version) => run(id, 'Cambios guardados', () => ordersService.updateOrder(id, input, version)),
      addPayment: (id, amount) => run(id, 'Pago registrado', () => ordersService.addPayment(id, amount)),
      setStatus: (id, newStatus) => run(id, STATUS_MESSAGES[newStatus], () => ordersService.updateOrderStatus(id, newStatus)),
      addPhoto: (id, blob, kind) => run(id, 'Foto agregada', () => ordersService.addOrderPhoto(id, blob, kind)),
      removePhoto: (id, photoId) => run(id, 'Foto quitada', () => ordersService.removeOrderPhoto(id, photoId)),
    }),
    [orders, status, savingIds, notice, run, showNotice, showError, createOrder, ensureRange, loaded, rangeErrors, fetchOrder, fetches, searchOrders, fetchUnpaid],
  )

  return <OrdersContext.Provider value={store}>{children}</OrdersContext.Provider>
}
