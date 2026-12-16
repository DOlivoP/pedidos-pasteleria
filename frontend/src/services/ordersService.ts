import type { CreateOrderInput, Order, OrderInput, OrderStatus } from '../types/order'
import { addDays, dateKey, startOfDay } from '../utils/dates'
import { normalizeText, remainingTotal } from '../utils/orders'
import { currentAuthor, requireCurrentUser } from './authService'
import { orderFromDto, orderInputToDto, orderToDto, type OrderDto } from './dto'
import { ServiceError } from './errors'
import { formatPrice, getPaymentSummary } from '../utils/payments'
import { newId, readJson, simulateNetwork, writeJson } from './mock/network'
import { createSampleOrders } from './mock/sampleOrders'
import { assertReviewable, markAccepted } from './requestsService'
import { readModel } from './catalogService'
import { copyPhoto, deletePhoto, uploadPhoto } from './photosService'
import type { OrderLine, OrderLineInput, OrderPhoto } from '../types/order'
import { buildLine } from './mock/linePricing'
import { readStoredProducts } from './productsService'
import { readStoredShop } from './shopService'
import * as api from './api/ordersApi'
import { isApiEnabled } from './http'

/*
  Pedidos. Cada función regresa una promesa y funciona de dos formas:
  - Con VITE_API_URL, habla con la API de Spring Boot (ver api/ordersApi.ts).
  - Sin ella, en modo muestra: los pedidos viven en localStorage, guardados como DTOs (JSON).
  Las pantallas no saben cuál de las dos se usa.
*/

// v2: desde la Fase 26 los pedidos llevan renglones de productos en lugar de pasteles y extras.
const ORDERS_KEY = 'orders.v2'
/** El día en que se crearon los pedidos de ejemplo ("2026-12-08"). */
const SEED_DAY_KEY = 'orders.seedDay'

/**
 * Los pedidos de ejemplo se acomodan alrededor de hoy. Si se crearon otro día,
 * se vuelven a crear: así el modo muestra nunca amanece vacío.
 */
function loadAll(): OrderDto[] {
  const today = dateKey(new Date())
  const stored = readJson<OrderDto[]>(ORDERS_KEY)
  if (stored && readJson<string>(SEED_DAY_KEY) === today) return stored
  const seeded = createSampleOrders(readStoredProducts(), readStoredShop().deliveryFee).map(orderToDto)
  saveAll(seeded)
  writeJson(SEED_DAY_KEY, today)
  return seeded
}

function saveAll(orders: OrderDto[]): void {
  writeJson(ORDERS_KEY, orders)
}

function findIndex(orders: OrderDto[], id: string): number {
  const index = orders.findIndex((o) => o.id === id)
  if (index === -1) throw new ServiceError('not-found', 'No encontramos este pedido.')
  return index
}

/** Lo que ya se pagó de un pedido guardado. */
function paidSoFar(order: OrderDto): number {
  return order.payments.reduce((sum, p) => sum + p.amount, 0)
}

/** Cambia un pedido guardado, le sube la versión, como haría la base, y regresa cómo quedó. */
function change(id: string, apply: (order: OrderDto) => OrderDto): Order {
  const orders = loadAll()
  const index = findIndex(orders, id)
  const changed = apply(orders[index])
  orders[index] = { ...changed, version: (changed.version ?? 0) + 1 }
  saveAll(orders)
  return orderFromDto(orders[index])
}

/** Las mismas reglas que pondrá el backend con Bean Validation. */
function validate(input: OrderInput): void {
  if (!input.customer.name.trim()) throw new ServiceError('invalid', 'Falta el nombre del cliente.')
  if (input.lines.length === 0) throw new ServiceError('invalid', 'El pedido necesita al menos un producto.')
  if (input.lines.length > 20) throw new ServiceError('invalid', 'El pedido tiene demasiados productos.')
  if (!(input.totalPrice > 0)) throw new ServiceError('invalid', 'El precio debe ser mayor a cero.')
  if (Number.isNaN(input.deliveryAt.getTime())) throw new ServiceError('invalid', 'Revisa la fecha de entrega.')
  if (input.delivery.method === 'delivery' && !input.delivery.address.trim()) throw new ServiceError('invalid', 'Falta la dirección de entrega.')
}

/** Los pedidos guardados en este navegador, sin esperar. Para las cuentas del Resumen en modo muestra. */
export function readStoredOrders(): Order[] {
  return loadAll().map(orderFromDto)
}

/** Del día from (incluido) al día to (sin incluir), a medianoche en la hora del teléfono. */
export type DateRange = { from: Date; to: Date }

/**
 * Lo que la app carga al abrir: de 90 días atrás a un año adelante. Cubre la agenda, los
 * atrasados y lo que falta por cobrar. Lo de fuera se pide cuando una pantalla lo necesita.
 */
export function initialRange(today = new Date()): DateRange {
  const start = startOfDay(today)
  return { from: addDays(start, -90), to: addDays(start, 366) }
}

export async function getOrders(): Promise<Order[]> {
  return getOrdersBetween(initialRange())
}

/** Los pedidos que se entregan en el rango, como GET /api/orders?from=&to=. */
export async function getOrdersBetween({ from, to }: DateRange): Promise<Order[]> {
  if (isApiEnabled()) return api.getOrdersBetween(from, to)
  await simulateNetwork()
  requireCurrentUser()
  // En modo muestra también se respeta el rango, para que la app se porte igual que con la API.
  return loadAll()
    .map(orderFromDto)
    .filter((o) => o.deliveryAt >= from && o.deliveryAt < to)
}

export const SEARCH_MIN_LENGTH = 2
export const SEARCH_LIMIT = 50

/**
 * Busca en todos los pedidos, no solo en los cargados: por nombre del cliente (sin importar
 * mayúsculas ni acentos) o por parte del teléfono. Del más reciente al más viejo, hasta 50.
 */
export async function searchOrders(text: string): Promise<Order[]> {
  const q = text.trim()
  if (q.length < SEARCH_MIN_LENGTH) throw new ServiceError('invalid', 'Escribe al menos dos letras o números para buscar.')
  if (isApiEnabled()) return api.searchOrders(q)
  await simulateNetwork()
  requireCurrentUser()
  // Las mismas reglas que OrderRepository.searchByCustomer en el backend.
  const name = normalizeText(q)
  const digits = q.replace(/\D/g, '')
  return loadAll()
    .map(orderFromDto)
    .filter((o) => normalizeText(o.customer.name).includes(name) || (digits !== '' && o.customer.phone.replace(/[\s-]/g, '').includes(digits)))
    .sort((a, b) => b.deliveryAt.getTime() - a.deliveryAt.getTime())
    .slice(0, SEARCH_LIMIT)
}


/** Lo que falta por cobrar: la suma de los saldos y los pedidos que la forman. */
export type UnpaidOrders = { total: number; orders: Order[] }

/**
 * Los pedidos pendientes que todavía deben dinero, de cualquier fecha, del más próximo al más
 * lejano. Los entregados no cuentan: un pastel no sale de la pastelería sin pagarse completo.
 */
export async function getUnpaidOrders(): Promise<UnpaidOrders> {
  if (isApiEnabled()) return api.getUnpaidOrders()
  await simulateNetwork()
  requireCurrentUser()
  // Las mismas reglas que OrderRepository.findUnpaid en el backend.
  const orders = loadAll()
    .map(orderFromDto)
    .filter((o) => o.status === 'pending' && getPaymentSummary(o).remaining > 0)
    .sort((a, b) => a.deliveryAt.getTime() - b.deliveryAt.getTime())
  return { total: remainingTotal(orders), orders }
}
export async function getOrder(id: string): Promise<Order> {
  if (isApiEnabled()) return api.getOrder(id)
  await simulateNetwork()
  requireCurrentUser()
  const orders = loadAll()
  return orderFromDto(orders[findIndex(orders, id)])
}

/**
 * Con requestId, el pedido sale de una solicitud del link público: se queda con sus fotos y la
 * solicitud se marca como aceptada. En modo muestra son dos pasos en el navegador, y si la app
 * se cierra entre los dos, la solicitud queda sin marcar. Con la API es una sola transacción.
 */
export async function createOrder(input: CreateOrderInput): Promise<Order> {
  validate(input)
  if (input.deposit < 0) throw new ServiceError('invalid', 'El anticipo no puede ser negativo.')
  if (input.deposit > input.totalPrice) throw new ServiceError('invalid', `El anticipo no puede ser mayor al precio (${formatPrice(input.totalPrice)}).`)
  // Con la API, POST /api/orders con requestId crea el pedido y acepta la solicitud en una sola
  // transacción. Si alguien ya la revisó, responde 409. Las solicitudes de la API todavía no
  // traen fotos ni modelos (Fase 12), así que no hay fotos que copiar.
  if (isApiEnabled()) return api.createOrder(input)

  const request = input.requestId ? assertReviewable(input.requestId) : undefined

  await simulateNetwork()
  const user = currentAuthor()
  const photos = request ? await photosFromRequest(request.referencePhotoId, request.modelId) : []
  const now = new Date().toISOString()
  const id = newId()
  const products = readStoredProducts()
  const order: OrderDto = {
    ...orderInputToDto(input),
    lines: input.lines.map((line) => ({ id: newId(), ...buildLine(products, line) })),
    id,
    payments: input.deposit > 0 ? [{ id: newId(), amount: input.deposit, paidAt: now, receivedBy: user }] : [],
    photos,
    status: 'pending',
    createdBy: user,
    createdAt: now,
    version: 0,
  }
  const orders = loadAll()
  orders.push(order)
  saveAll(orders)
  if (request) markAccepted(request.id, id)
  return orderFromDto(order)
}

/** version: la que tenía el pedido cuando se abrió el formulario. */
export async function updateOrder(id: string, input: OrderInput, version: number): Promise<Order> {
  validate(input)
  if (isApiEnabled()) return api.updateOrder(id, input, version)
  await simulateNetwork()
  requireCurrentUser()
  return change(id, (order) => {
    if ((order.version ?? 0) !== version) throw new ServiceError('conflict', 'Alguien más cambió este pedido. Recárgalo y vuelve a intentarlo.')
    const paid = paidSoFar(order)
    if (input.totalPrice < paid) throw new ServiceError('invalid', `El precio no puede ser menor a lo que ya pagaron (${formatPrice(paid)}).`)
    return { ...order, ...orderInputToDto(input), lines: keepOrBuild(order.lines, input.lines) }
  })
}

/**
 * Los renglones al editar, como OrderService en la API. Uno con keepLineId se queda tal cual,
 * con sus precios de cuando se pidió; los demás se arman con los precios de hoy.
 */
function keepOrBuild(current: OrderLine[], inputs: OrderLineInput[]): OrderLine[] {
  const products = readStoredProducts()
  const kept = new Set<string>()
  return inputs.map((input) => {
    if (!('keepLineId' in input)) return { id: newId(), ...buildLine(products, input) }
    if (kept.has(input.keepLineId)) throw new ServiceError('invalid', 'Un renglón viene repetido.')
    kept.add(input.keepLineId)
    const line = current.find((l) => l.id === input.keepLineId)
    if (!line) throw new ServiceError('invalid', 'Uno de los renglones ya no es de este pedido. Recárgalo y vuelve a intentarlo.')
    return line
  })
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  if (isApiEnabled()) return api.updateOrderStatus(id, status)
  await simulateNetwork()
  requireCurrentUser()
  return change(id, (order) => {
    // Como el backend: un pastel no sale de la pastelería sin pagarse completo.
    const remaining = order.totalPrice - paidSoFar(order)
    if (status === 'delivered' && remaining > 0) {
      throw new ServiceError('invalid', `Falta cobrar ${formatPrice(remaining)}. Registra el pago antes de marcarlo entregado.`)
    }
    return { ...order, status }
  })
}

export async function addPayment(id: string, amount: number): Promise<Order> {
  if (!(amount > 0)) throw new ServiceError('invalid', 'Escribe cuánto pagaron.')
  if (isApiEnabled()) return api.addPayment(id, amount)
  await simulateNetwork()
  const user = currentAuthor()
  return change(id, (order) => {
    // Un pago de más casi siempre es un error de dedo; si dejan propina, se anota en el diseño.
    const remaining = order.totalPrice - paidSoFar(order)
    if (amount > remaining) throw new ServiceError('invalid', `Es más de lo que falta (${formatPrice(remaining)}).`)
    return {
      ...order,
      payments: [...order.payments, { id: newId(), amount, paidAt: new Date().toISOString(), receivedBy: user }],
    }
  })
}

/**
 * Al aceptar una solicitud, el pedido se queda con copias de la foto del cliente
 * y de la foto del modelo, para no depender de que esas sigan existiendo.
 */
async function photosFromRequest(referencePhotoId: string | undefined, modelId: string | undefined): Promise<OrderPhoto[]> {
  const sources = [referencePhotoId, (modelId ? readModel(modelId)?.photoId : undefined)].filter((id): id is string => !!id)
  const photos: OrderPhoto[] = []
  for (const id of sources) {
    try {
      photos.push({ id: await copyPhoto(id), kind: 'reference' })
    } catch {
      // Si la foto ya no existe, el pedido se crea sin ella.
    }
  }
  return photos
}

/** Con la API: POST /api/orders/{id}/photos, con la foto y su tipo. */
export async function addOrderPhoto(id: string, blob: Blob, kind: OrderPhoto['kind']): Promise<Order> {
  if (isApiEnabled()) return api.addPhoto(id, blob, kind)
  await simulateNetwork()
  requireCurrentUser()
  findIndex(loadAll(), id)
  const photoId = await uploadPhoto(blob)
  return change(id, (order) => ({ ...order, photos: [...(order.photos ?? []), { id: photoId, kind }] }))
}

/** Con la API: DELETE /api/orders/{id}/photos/{photoId}. El servidor borra el archivo. */
export async function removeOrderPhoto(id: string, photoId: string): Promise<Order> {
  if (isApiEnabled()) return api.removePhoto(id, photoId)
  await simulateNetwork()
  requireCurrentUser()
  const order = change(id, (o) => ({ ...o, photos: (o.photos ?? []).filter((p) => p.id !== photoId) }))
  await deletePhoto(photoId)
  return order
}
