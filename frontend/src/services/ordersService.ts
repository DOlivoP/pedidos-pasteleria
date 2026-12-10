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
import * as api from './api/ordersApi'
import { isApiEnabled } from './http'

/*
  Pedidos. Cada función regresa una promesa y funciona de dos formas:
  - Con VITE_API_URL, habla con la API de Spring Boot (ver api/ordersApi.ts).
  - Sin ella, en modo muestra: los pedidos viven en localStorage, guardados como DTOs (JSON).
  Las pantallas no saben cuál de las dos se usa.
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
  if (input.items.length === 0) throw new ServiceError('invalid', 'El pedido necesita al menos un producto.')
  if (!(input.totalPrice > 0)) throw new ServiceError('invalid', 'El precio debe ser mayor a cero.')
  if (!['simple', 'medium', 'elaborate'].includes(input.decoration)) throw new ServiceError('invalid', 'Escoge el nivel de decoración.')
  if (Number.isNaN(input.deliveryAt.getTime())) throw new ServiceError('invalid', 'Revisa la fecha de entrega.')
  if (input.delivery.method === 'delivery' && !input.delivery.address.trim()) throw new ServiceError('invalid', 'Falta la dirección de entrega.')
}

export async function getOrders(): Promise<Order[]> {
  if (isApiEnabled()) return api.getOrders()
  await simulateNetwork()
  requireCurrentUser()
  return loadAll().map(orderFromDto)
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
 * solicitud se marca como aceptada.
 * TODO backend (Fase 11): con las solicitudes en la API, el pedido y la solicitud se guardan
 * en una sola transacción. Hoy, si la app se cierra entre los dos pasos, la solicitud queda
 * sin marcar aunque el pedido ya exista.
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
  const user = requireCurrentUser()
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
    return { ...order, ...orderInputToDto(input) }
  })
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  if (isApiEnabled()) return api.updateOrderStatus(id, status)
  await simulateNetwork()
  requireCurrentUser()
  return change(id, (order) => ({ ...order, status }))
}

export async function addPayment(id: string, amount: number): Promise<Order> {
  if (!(amount > 0)) throw new ServiceError('invalid', 'Escribe cuánto pagaron.')
  if (isApiEnabled()) return api.addPayment(id, amount)
  await simulateNetwork()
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

// TODO backend (Fase 12): POST /api/orders/{id}/photos (multipart, con el tipo de foto)
export async function addOrderPhoto(id: string, blob: Blob, kind: OrderPhoto['kind']): Promise<Order> {
  if (isApiEnabled()) {
    // Primero se revisa que el pedido exista, para no subir una foto que nadie va a usar.
    const order = await api.getOrder(id)
    const photos = [...order.photos, { id: await uploadPhoto(blob), kind }]
    api.writeOrderPhotos(id, photos)
    return { ...order, photos }
  }
  await simulateNetwork()
  requireCurrentUser()
  findIndex(loadAll(), id)
  const photoId = await uploadPhoto(blob)
  return change(id, (order) => ({ ...order, photos: [...(order.photos ?? []), { id: photoId, kind }] }))
}

// TODO backend (Fase 12): DELETE /api/orders/{id}/photos/{photoId}
export async function removeOrderPhoto(id: string, photoId: string): Promise<Order> {
  if (isApiEnabled()) {
    const order = await api.getOrder(id)
    const photos = order.photos.filter((p) => p.id !== photoId)
    api.writeOrderPhotos(id, photos)
    await deletePhoto(photoId)
    return { ...order, photos }
  }
  await simulateNetwork()
  requireCurrentUser()
  const order = change(id, (o) => ({ ...o, photos: (o.photos ?? []).filter((p) => p.id !== photoId) }))
  await deletePhoto(photoId)
  return order
}
