import { createContext, useContext } from 'react'
import type { CreateOrderInput, Order, OrderInput, OrderStatus } from '../types/order'
import type { PriceList } from '../types/prices'
import type { OrderRequest } from '../types/request'
import type { CodeChallenge, User } from '../types/user'

export type LoadStatus = 'loading' | 'ready' | 'error'

export type Notice = {
  kind: 'success' | 'error'
  message: string
  /** Cambia con cada aviso, para que dos avisos iguales seguidos se vuelvan a mostrar. */
  id: number
}

export type OrdersStore = {
  status: LoadStatus
  /** Vuelve a intentar cargar los pedidos después de un error. */
  retry: () => void
  orders: Order[]
  /** Pedidos con un cambio que se está guardando en este momento. */
  savingIds: ReadonlySet<string>
  /** Aviso corto después de guardar: que salió bien o que algo falló. */
  notice: Notice | undefined
  clearNotice: () => void
  /** Muestra un aviso de éxito de otra parte de la app (por ejemplo, la bandeja). */
  showSuccess: (message: string) => void
  /** Muestra el aviso de error, o regresa a la entrada si la sesión ya no sirve. */
  showError: (error: unknown, fallback: string) => void
  getOrder: (id: string) => Order | undefined
  /*
    Cada cambio regresa el pedido como quedó, o undefined si falló
    (en ese caso el aviso de error ya se muestra; quien llama no tiene que hacer nada).
  */
  createOrder: (input: CreateOrderInput) => Promise<Order | undefined>
  updateOrder: (orderId: string, input: OrderInput) => Promise<Order | undefined>
  addPayment: (orderId: string, amount: number) => Promise<Order | undefined>
  setStatus: (orderId: string, status: OrderStatus) => Promise<Order | undefined>
}

export const OrdersContext = createContext<OrdersStore | null>(null)

export function useOrders(): OrdersStore {
  const store = useContext(OrdersContext)
  if (!store) throw new Error('useOrders necesita estar dentro de <OrdersProvider>')
  return store
}

export type Session = {
  status: 'checking' | 'signed-out' | 'signed-in'
  user: User | undefined
  /** Por qué se cerró la sesión cuando la persona no lo pidió (por ejemplo, venció). */
  signedOutReason: string | undefined
  /*
    Los pasos para entrar. Si algo falla lanzan un ServiceError con el mensaje
    listo para mostrarse.
  */
  requestLoginCode: (contact: string) => Promise<CodeChallenge>
  requestSignupCode: (name: string, contact: string) => Promise<CodeChallenge>
  /** Confirma el código; si es correcto, la app pasa a las pantallas de adentro. */
  verifyCode: (contact: string, code: string) => Promise<void>
  logout: () => void
  /** Cierra la sesión porque el servidor ya no la acepta, y explica por qué. */
  expire: (reason: string) => void
}

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession necesita estar dentro de <SessionProvider>')
  return session
}

export type PricesStore = {
  status: LoadStatus
  retry: () => void
  /** Undefined mientras carga o si falló. */
  priceList: PriceList | undefined
  /** Guarda la lista completa. Si falla, lanza un ServiceError con el mensaje listo para mostrarse. */
  save: (list: PriceList) => Promise<void>
}

export const PricesContext = createContext<PricesStore | null>(null)

export function usePrices(): PricesStore {
  const store = useContext(PricesContext)
  if (!store) throw new Error('usePrices necesita estar dentro de <PricesProvider>')
  return store
}

export type RequestsStore = {
  status: LoadStatus
  retry: () => void
  requests: OrderRequest[]
  /** Cuántas solicitudes nuevas hay, para el número de la pestaña. */
  newCount: number
  getRequest: (id: string) => OrderRequest | undefined
  /** Vuelve a pedir la bandeja sin mostrar el estado de carga. */
  refresh: () => void
  /** Regresa la solicitud como quedó, o undefined si falló (el aviso de error ya se muestra). */
  reject: (id: string) => Promise<OrderRequest | undefined>
}

export const RequestsContext = createContext<RequestsStore | null>(null)

export function useRequests(): RequestsStore {
  const store = useContext(RequestsContext)
  if (!store) throw new Error('useRequests necesita estar dentro de <RequestsProvider>')
  return store
}
