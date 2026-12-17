import { createContext, useContext } from 'react'
import type { CreateOrderInput, Order, OrderInput, OrderStatus, OrderPhoto } from '../types/order'
import type { CatalogModel, CatalogModelInput } from '../types/catalog'
import type { Product, ProductInput } from '../types/product'
import type { OrderRequest } from '../types/request'
import type { PaletteId } from '../config/palettes'
import type { CodeChallenge, SessionUser } from '../types/user'
import type { DateRange, UnpaidOrders } from '../services/ordersService'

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
    Al abrir solo se cargan los pedidos de 90 días atrás a un año adelante (initialRange).
    Lo de fuera se pide con estas funciones y se junta con lo que ya hay: cada pedido está una
    sola vez en memoria, así que un cambio se ve en todas las pantallas.
  */
  /** Pide los pedidos del rango si todavía no están. Se puede llamar varias veces: solo pide una. */
  ensureRange: (range: DateRange) => void
  /** ready cuando todo el rango está en memoria. */
  rangeStatus: (range: DateRange) => LoadStatus
  /** Pide un pedido que no está en memoria, por ejemplo uno viejo abierto desde un link. */
  fetchOrder: (id: string) => void
  /** missing si el servidor dice que no existe. */
  fetchStatus: (id: string) => LoadStatus | 'missing'
  /** Busca en todos los pedidos, no solo en los cargados. Lo que encuentra se queda en memoria. */
  searchOrders: (text: string) => Promise<Order[]>
  /** Lo que falta por cobrar en toda la pastelería. Los pedidos que llegan se quedan en memoria. */
  fetchUnpaid: () => Promise<UnpaidOrders>
  /*
    Cada cambio regresa el pedido como quedó, o undefined si falló
    (en ese caso el aviso de error ya se muestra; quien llama no tiene que hacer nada).
  */
  /** Con foto, la sube después de crear el pedido. Si solo falla la foto, el pedido queda guardado. */
  createOrder: (input: CreateOrderInput, photo?: Blob) => Promise<Order | undefined>
  /** version: la que tenía el pedido cuando se abrió el formulario. */
  updateOrder: (orderId: string, input: OrderInput, version: number) => Promise<Order | undefined>
  addPayment: (orderId: string, amount: number) => Promise<Order | undefined>
  setStatus: (orderId: string, status: OrderStatus) => Promise<Order | undefined>
  addPhoto: (orderId: string, blob: Blob, kind: OrderPhoto['kind']) => Promise<Order | undefined>
  removePhoto: (orderId: string, photoId: string) => Promise<Order | undefined>
}

export const OrdersContext = createContext<OrdersStore | null>(null)

export function useOrders(): OrdersStore {
  const store = useContext(OrdersContext)
  if (!store) throw new Error('useOrders necesita estar dentro de <OrdersProvider>')
  return store
}

export type Session = {
  status: 'checking' | 'signed-out' | 'signed-in'
  user: SessionUser | undefined
  /** Por qué se cerró la sesión cuando la persona no lo pidió (por ejemplo, venció). */
  signedOutReason: string | undefined
  /*
    Los pasos para entrar. Si algo falla lanzan un ServiceError con el mensaje
    listo para mostrarse.
  */
  requestLoginCode: (email: string) => Promise<CodeChallenge>
  requestSignupCode: (name: string, shopName: string, email: string) => Promise<CodeChallenge>
  /** Confirma el código; si es correcto, la app pasa a las pantallas de adentro. */
  verifyCode: (email: string, code: string) => Promise<void>
  /** Entra con correo y contraseña. */
  loginWithPassword: (email: string, password: string) => Promise<void>
  /** Crea o cambia la contraseña con un código, y abre la sesión (o la renueva si ya estaba abierta). */
  setPassword: (email: string, code: string, password: string) => Promise<void>
  logout: () => void
  /** Cierra la sesión porque el servidor ya no la acepta, y explica por qué. */
  expire: (reason: string) => void
  /** Vuelve a leer quién es la persona, por ejemplo después de cambiar su propio rol. */
  refreshUser: () => Promise<void>
}

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession necesita estar dentro de <SessionProvider>')
  return session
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

/** La foto de un modelo o producto mientras se edita: una que ya está guardada o una nueva que aún no se sube. */
export type PhotoDraft = { kind: 'stored'; id: string; copy: boolean } | { kind: 'new'; blob: Blob }

export type CatalogStore = {
  status: LoadStatus
  retry: () => void
  models: CatalogModel[]
  getModel: (id: string) => CatalogModel | undefined
  /**
   * Crea (sin id) o cambia un modelo. Sube la foto nueva o copia la de un pedido
   * antes de guardar. Regresa el modelo, o undefined si falló (el aviso ya se muestra).
   */
  save: (id: string | undefined, fields: Omit<CatalogModelInput, 'photoId'>, photo: PhotoDraft) => Promise<CatalogModel | undefined>
  remove: (id: string) => Promise<boolean>
  move: (id: string, direction: -1 | 1) => Promise<void>
  /** Quita de la lista los modelos de un producto que se acaba de borrar (el servidor ya los borró). */
  forgetProduct: (productId: string) => void
}

export const CatalogContext = createContext<CatalogStore | null>(null)

export function useCatalog(): CatalogStore {
  const store = useContext(CatalogContext)
  if (!store) throw new Error('useCatalog necesita estar dentro de <CatalogProvider>')
  return store
}

/** La foto de un producto mientras se edita. A diferencia de un modelo, nunca viene de un pedido. */
export type ProductPhotoDraft = { kind: 'stored'; id: string } | { kind: 'new'; blob: Blob }

export type ProductsStore = {
  status: LoadStatus
  retry: () => void
  products: Product[]
  getProduct: (id: string) => Product | undefined
  /**
   * Crea (sin id) o cambia un producto completo. Sube la foto nueva antes de guardar; null es sin foto.
   * Regresa el producto, o undefined si falló (el aviso ya se muestra).
   */
  save: (id: string | undefined, fields: Omit<ProductInput, 'photoId'>, photo: ProductPhotoDraft | null) => Promise<Product | undefined>
  remove: (id: string) => Promise<boolean>
}

export const ProductsContext = createContext<ProductsStore | null>(null)

export function useProducts(): ProductsStore {
  const store = useContext(ProductsContext)
  if (!store) throw new Error('useProducts necesita estar dentro de <ProductsProvider>')
  return store
}

/** La marca que se ve en la app: el nombre, el color de los botones y el logo. */
export type CurrentBrand = {
  name: string
  palette: PaletteId
  logoPhotoId: string | null
}

export type BrandStore = {
  brand: CurrentBrand
  /** Después de guardar la marca en Ajustes, para que se vea en toda la app sin recargar. */
  setBrand: (brand: CurrentBrand) => void
  /** Pide la marca a la API. Se llama al entrar a la cuenta. */
  refresh: () => void
  /**
   * Regresa a la marca neutral. Para cuando la pastelería guardada en el dispositivo ya no es de
   * nadie: se borró, o la persona eligió "Usar otra cuenta" en la entrada.
   */
  forgetBrand: () => void
  /**
   * Si falta la configuración inicial. "unknown" mientras llega la pastelería; si no se pudo
   * cargar queda en "done", para no detener la app por eso.
   */
  setup: SetupStatus
  /** Después de terminar o saltar la configuración inicial. */
  finishSetup: () => void
  /** Lo que cuesta el envío. undefined mientras llega la pastelería o si no se pudo cargar. */
  deliveryFee: number | undefined
  /** Después de cambiarlo en Ajustes. */
  setDeliveryFee: (fee: number) => void
}

export type SetupStatus = 'unknown' | 'pending' | 'done'

export const BrandContext = createContext<BrandStore | null>(null)

export function useBrand(): BrandStore {
  const store = useContext(BrandContext)
  if (!store) throw new Error('useBrand necesita estar dentro de <BrandProvider>')
  return store
}
