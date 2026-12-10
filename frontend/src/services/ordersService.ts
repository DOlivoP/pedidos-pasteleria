import type { CreateOrderInput, Order, OrderInput, OrderStatus } from '../types/order'
import { dateKey } from '../utils/dates'
import { requireCurrentUser } from './authService'
import { orderFromDto, orderInputToDto, orderToDto, type OrderDto } from './dto'
import { ServiceError } from './errors'
import { formatPrice } from '../utils/payments'
import { newId, readJson, simulateNetwork, writeJson } from './mock/network'
import { createSampleOrders } from './mock/sampleOrders'
import { assertReviewable, markAccepted } from './requestsService'
import { readModel } from './catalogService'
import { copyPhoto, deletePhoto, uploadPhoto } from './photosService'
import type { OrderPhoto } from '../types/order'

/*
  Pedidos. Cada función regresa una promesa, igual que una llamada a la API.
  Por ahora los pedidos viven en localStorage, guardados como DTOs (JSON).
  Cuando llegue el backend, solo cambia el cuerpo de estas funciones.
*/

const ORDERS_KEY = 'orders.v1'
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
  const seeded = createSampleOrders().map(orderToDto)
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

/** Cambia un pedido guardado y regresa cómo quedó. */
/** Lo que ya se pagó de un pedido guardado. */
function paidSoFar(order: OrderDto): number {
  return order.payments.reduce((sum, p) => sum + p.amount, 0)
}

function change(id: string, apply: (order: OrderDto) => OrderDto): Order {
  const orders = loadAll()
  const index = findIndex(orders, id)
  orders[index] = apply(orders[index])
  saveAll(orders)
  return orderFromDto(orders[index])
}

/** Las mismas reglas que pondrá el backend con Bean Validation. */
function validate(input: OrderInput): void {
  if (!input.customer.name.trim()) throw new ServiceError('invalid', 'Falta el nombre del cliente.')
  if (input.items.length === 0) throw new ServiceError('invalid', 'El pedido necesita al menos un producto.')
  if (!(input.totalPrice > 0)) throw new ServiceError('invalid', 'El precio debe ser mayor a cero.')
  if (!['simple', 'medium', 'elaborate'].includes(input.decoration)) throw new ServiceError('invalid', 'Escoge el nivel de decoración.')
  if (Number.isNaN(input.deliveryAt.getTime())) throw new ServiceError('invalid', 'Revisa la fecha de entrega.')
  if (input.delivery.method === 'delivery' && !input.delivery.address.trim()) throw new ServiceError('invalid', 'Falta la dirección de entrega.')
}

// TODO backend: GET /api/orders (con un rango de fechas para no traer todo el historial).
export async function getOrders(): Promise<Order[]> {
  await simulateNetwork()
  requireCurrentUser()
  return loadAll().map(orderFromDto)
}

// TODO backend: GET /api/orders/{id}
export async function getOrder(id: string): Promise<Order> {
  await simulateNetwork()
  requireCurrentUser()
  const orders = loadAll()
  return orderFromDto(orders[findIndex(orders, id)])
}

// TODO backend: POST /api/orders. Con requestId, el pedido y la solicitud se guardan en una sola transacción.
export async function createOrder(input: CreateOrderInput): Promise<Order> {
  await simulateNetwork()
  validate(input)
  if (input.deposit < 0) throw new ServiceError('invalid', 'El anticipo no puede ser negativo.')
  if (input.deposit > input.totalPrice) throw new ServiceError('invalid', `El anticipo no puede ser mayor al precio (${formatPrice(input.totalPrice)}).`)
  const user = requireCurrentUser()
  const request = input.requestId ? assertReviewable(input.requestId) : undefined
  const photos = request ? await photosFromRequest(request.referencePhotoId, request.modelId) : []
  const now = new Date().toISOString()
  const id = newId()
  const order: OrderDto = {
    ...orderInputToDto(input),
    id,
    payments: input.deposit > 0 ? [{ id: newId(), amount: input.deposit, paidAt: now, receivedBy: user }] : [],
    photos,
    status: 'pending',
    createdBy: user,
    createdAt: now,
  }
  const orders = loadAll()
  orders.push(order)
  saveAll(orders)
  if (input.requestId) markAccepted(input.requestId, id)
  return orderFromDto(order)
}

// TODO backend: PUT /api/orders/{id}
export async function updateOrder(id: string, input: OrderInput): Promise<Order> {
  await simulateNetwork()
  validate(input)
  requireCurrentUser()
  return change(id, (order) => {
    const paid = paidSoFar(order)
    if (input.totalPrice < paid) throw new ServiceError('invalid', `El precio no puede ser menor a lo que ya pagaron (${formatPrice(paid)}).`)
    return { ...order, ...orderInputToDto(input) }
  })
}

// TODO backend: PATCH /api/orders/{id}/status
export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  await simulateNetwork()
  requireCurrentUser()
  return change(id, (order) => ({ ...order, status }))
}

// TODO backend: POST /api/orders/{id}/payments
export async function addPayment(id: string, amount: number): Promise<Order> {
  await simulateNetwork()
  if (!(amount > 0)) throw new ServiceError('invalid', 'Escribe cuánto pagaron.')
  const user = requireCurrentUser()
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

// TODO backend: POST /api/orders/{id}/photos (multipart, con el tipo de foto)
export async function addOrderPhoto(id: string, blob: Blob, kind: OrderPhoto['kind']): Promise<Order> {
  await simulateNetwork()
  requireCurrentUser()
  // Primero se revisa que el pedido exista, para no subir una foto que nadie va a usar.
  findIndex(loadAll(), id)
  const photoId = await uploadPhoto(blob)
  return change(id, (order) => ({ ...order, photos: [...(order.photos ?? []), { id: photoId, kind }] }))
}

// TODO backend: DELETE /api/orders/{id}/photos/{photoId}
export async function removeOrderPhoto(id: string, photoId: string): Promise<Order> {
  await simulateNetwork()
  requireCurrentUser()
  const order = change(id, (o) => ({ ...o, photos: (o.photos ?? []).filter((p) => p.id !== photoId) }))
  await deletePhoto(photoId)
  return order
}
