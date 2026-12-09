import { createContext, useContext } from 'react'
import type { User } from '../config'
import type { Order, OrderStatus, Payment } from '../types/order'

export type LoadStatus = 'loading' | 'ready' | 'error'

export type OrdersStore = {
  status: LoadStatus
  /** Vuelve a intentar cargar los pedidos después de un error. */
  retry: () => void
  orders: Order[]
  /** Pedidos guardados en el celular que todavía no suben (sin internet). */
  unsyncedIds: ReadonlySet<string>
  /** Mensaje si algo no se pudo guardar. */
  writeError: string | undefined
  clearWriteError: () => void
  getOrder: (id: string) => Order | undefined
  saveOrder: (order: Order) => void
  addPayment: (orderId: string, payment: Payment) => void
  setStatus: (orderId: string, status: OrderStatus) => void
}

export const OrdersContext = createContext<OrdersStore | null>(null)

export function useOrders(): OrdersStore {
  const store = useContext(OrdersContext)
  if (!store) throw new Error('useOrders necesita estar dentro de <OrdersProvider>')
  return store
}

export type Session = {
  /** "demo": pedidos de ejemplo en el celular. "firebase": pedidos reales compartidos. */
  mode: 'demo' | 'firebase'
  status: 'checking' | 'signed-out' | 'signed-in'
  user: User | undefined
  /** Regresa un mensaje de error, o nada si entró bien. */
  login: (userId: string, password: string) => Promise<string | undefined>
  logout: () => void
}

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession necesita estar dentro de <SessionProvider>')
  return session
}

/** La persona que tiene la sesión abierta (las pantallas solo se ven con sesión). */
export function useCurrentUser(): User {
  const { user } = useSession()
  if (!user) throw new Error('No hay sesión abierta')
  return user
}
