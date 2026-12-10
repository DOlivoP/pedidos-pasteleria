import type { CreateOrderInput, Order, OrderInput, OrderPhoto, OrderStatus } from '../../types/order'
import { addDays, startOfDay } from '../../utils/dates'
import { orderFromDto, orderInputToDto, type OrderDto } from '../dto'
import { apiRequest } from '../http'
import { readJson, writeJson } from '../mock/network'

/*
  Los pedidos en la API. Las fotos todavía no: siguen en el navegador (IndexedDB) y aquí se
  guarda qué fotos tiene cada pedido.
  TODO backend (Fase 12): las fotos se suben a la API y llegan dentro del pedido.
*/

/** Lo que responde la API: un OrderDto sin fotos. */
type OrderResponse = Omit<OrderDto, 'photos'>

const PHOTOS_KEY = 'orderPhotos.v1'

function readAllPhotos(): Record<string, OrderPhoto[]> {
  return readJson<Record<string, OrderPhoto[]>>(PHOTOS_KEY) ?? {}
}

export function readOrderPhotos(orderId: string): OrderPhoto[] {
  return readAllPhotos()[orderId] ?? []
}

export function writeOrderPhotos(orderId: string, photos: OrderPhoto[]): void {
  writeJson(PHOTOS_KEY, { ...readAllPhotos(), [orderId]: photos })
}

function toOrder(response: OrderResponse): Order {
  return orderFromDto({ ...response, photos: readOrderPhotos(response.id) })
}

/**
 * Los pedidos de 90 días atrás a un año adelante: lo que usan la agenda y los pendientes.
 * TODO backend: pedir por rango cuando haya una pantalla de historial.
 */
export async function getOrders(): Promise<Order[]> {
  const today = startOfDay(new Date())
  const params = new URLSearchParams({
    from: addDays(today, -90).toISOString(),
    to: addDays(today, 366).toISOString(),
  })
  return (await apiRequest<OrderResponse[]>('GET', `/orders?${params}`)).map(toOrder)
}

export async function getOrder(id: string): Promise<Order> {
  return toOrder(await apiRequest<OrderResponse>('GET', `/orders/${encodeURIComponent(id)}`))
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  return toOrder(await apiRequest<OrderResponse>('POST', '/orders', { ...orderInputToDto(input), deposit: input.deposit, requestId: input.requestId }))
}

export async function updateOrder(id: string, input: OrderInput, version: number): Promise<Order> {
  return toOrder(await apiRequest<OrderResponse>('PUT', `/orders/${encodeURIComponent(id)}`, { ...orderInputToDto(input), version }))
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  return toOrder(await apiRequest<OrderResponse>('PATCH', `/orders/${encodeURIComponent(id)}/status`, { status }))
}

export async function addPayment(id: string, amount: number): Promise<Order> {
  return toOrder(await apiRequest<OrderResponse>('POST', `/orders/${encodeURIComponent(id)}/payments`, { amount }))
}
