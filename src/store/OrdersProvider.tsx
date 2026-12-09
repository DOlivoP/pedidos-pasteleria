import { arrayUnion, collection, doc, onSnapshot, query, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DAYS_OF_HISTORY } from '../config'
import { createSampleOrders } from '../data/sampleOrders'
import { firebase } from '../firebase'
import type { Order, OrderStatus, Payment } from '../types/order'
import { addDays, dateKey, startOfDay } from '../utils/dates'
import { OrdersContext, type LoadStatus, type OrdersStore } from './context'
import { ORDERS_COLLECTION, orderFromDoc, orderToDoc, paymentToDoc } from './firestoreOrders'
import { loadOrders, saveOrders } from './storage'

const NO_IDS: ReadonlySet<string> = new Set()

export function OrdersProvider({ children }: { children: ReactNode }) {
  return firebase ? <FirebaseOrders>{children}</FirebaseOrders> : <DemoOrders>{children}</DemoOrders>
}

/* ---------- Modo muestra: pedidos de ejemplo guardados en el celular ---------- */

function DemoOrders({ children }: { children: ReactNode }) {
  const [day] = useState(() => dateKey(new Date()))
  const [orders, setOrders] = useState<Order[]>(() => loadOrders(day) ?? createSampleOrders())

  useEffect(() => saveOrders(orders, day), [orders, day])

  const update = useCallback((id: string, change: (order: Order) => Order) => {
    setOrders((list) => list.map((o) => (o.id === id ? change(o) : o)))
  }, [])

  const store = useMemo<OrdersStore>(
    () => ({
      status: 'ready',
      retry: () => {},
      orders,
      unsyncedIds: NO_IDS,
      writeError: undefined,
      clearWriteError: () => {},
      getOrder: (id) => orders.find((o) => o.id === id),
      saveOrder: (order) =>
        setOrders((list) => (list.some((o) => o.id === order.id) ? list.map((o) => (o.id === order.id ? order : o)) : [...list, order])),
      addPayment: (id, payment: Payment) => update(id, (o) => ({ ...o, payments: [...o.payments, payment] })),
      setStatus: (id, status: OrderStatus) => update(id, (o) => ({ ...o, status })),
    }),
    [orders, update],
  )

  return <OrdersContext.Provider value={store}>{children}</OrdersContext.Provider>
}

/* ---------- Firebase: pedidos compartidos entre los celulares ---------- */

function writeErrorMessage(error: unknown): string {
  const code = (error as { code?: string }).code
  if (code === 'permission-denied') return 'No se guardó: tu cuenta no tiene permiso. Revisa que tu correo esté dado de alta.'
  return 'No se pudo guardar el último cambio. Revisa tu internet e intenta otra vez.'
}

function FirebaseOrders({ children }: { children: ReactNode }) {
  const { db } = firebase!
  const [orders, setOrders] = useState<Order[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [unsyncedIds, setUnsyncedIds] = useState<ReadonlySet<string>>(NO_IDS)
  const [writeError, setWriteError] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Solo los pedidos recientes y futuros: así cada apertura de la app lee menos.
    const since = Timestamp.fromDate(addDays(startOfDay(new Date()), -DAYS_OF_HISTORY))
    const recent = query(collection(db, ORDERS_COLLECTION), where('deliveryAt', '>=', since))

    // includeMetadataChanges avisa también cuándo un cambio ya subió al servidor.
    return onSnapshot(
      recent,
      { includeMetadataChanges: true },
      (snapshot) => {
        setOrders(snapshot.docs.map(orderFromDoc))
        setUnsyncedIds(new Set(snapshot.docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id)))
        setStatus('ready')
      },
      (error) => {
        console.error('No se pudieron cargar los pedidos', error)
        setStatus('error')
      },
    )
  }, [db, attempt])

  const store = useMemo<OrdersStore>(() => {
    const ref = (id: string) => doc(db, ORDERS_COLLECTION, id)
    // Sin internet, Firestore guarda en el celular al momento y la promesa
    // termina hasta que sube. Por eso no se espera: solo se avisa si falla.
    const report = (error: unknown) => {
      console.error('No se pudo guardar', error)
      setWriteError(writeErrorMessage(error))
    }
    return {
      status,
      retry: () => {
        setStatus('loading')
        setAttempt((n) => n + 1)
      },
      orders,
      unsyncedIds,
      writeError,
      clearWriteError: () => setWriteError(undefined),
      getOrder: (id) => orders.find((o) => o.id === id),
      saveOrder: (order) => {
        setDoc(ref(order.id), orderToDoc(order)).catch(report)
      },
      addPayment: (id, payment) => {
        updateDoc(ref(id), { payments: arrayUnion(paymentToDoc(payment)) }).catch(report)
      },
      setStatus: (id, newStatus) => {
        updateDoc(ref(id), { status: newStatus }).catch(report)
      },
    }
  }, [db, orders, status, unsyncedIds, writeError])

  return <OrdersContext.Provider value={store}>{children}</OrdersContext.Provider>
}
