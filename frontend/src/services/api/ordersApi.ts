import type { CreateOrderInput, Order, OrderInput, OrderPhoto, OrderStatus } from '../../types/order'
import { orderFromDto, orderInputToDto, type OrderDto } from '../dto'
import { apiRequest } from '../http'
import { photoForm } from '../photosService'

/* Los pedidos en la API. Cada respuesta es un OrderDto, con sus fotos. */

/** Los que se entregan de from (incluido) a to (sin incluir). La API acepta hasta dos años. */
export async function getOrdersBetween(from: Date, to: Date): Promise<Order[]> {
  const params = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() })
  return (await apiRequest<OrderDto[]>('GET', `/orders?${params}`)).map(orderFromDto)
}

/** En todos los pedidos, por nombre o teléfono del cliente. */
export async function searchOrders(q: string): Promise<Order[]> {
  return (await apiRequest<OrderDto[]>('GET', `/orders/search?${new URLSearchParams({ q })}`)).map(orderFromDto)
}

export async function getOrder(id: string): Promise<Order> {
  return orderFromDto(await apiRequest<OrderDto>('GET', `/orders/${encodeURIComponent(id)}`))
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  return orderFromDto(await apiRequest<OrderDto>('POST', '/orders', { ...orderInputToDto(input), deposit: input.deposit, requestId: input.requestId }))
}

export async function updateOrder(id: string, input: OrderInput, version: number): Promise<Order> {
  return orderFromDto(await apiRequest<OrderDto>('PUT', `/orders/${encodeURIComponent(id)}`, { ...orderInputToDto(input), version }))
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  return orderFromDto(await apiRequest<OrderDto>('PATCH', `/orders/${encodeURIComponent(id)}/status`, { status }))
}

export async function addPayment(id: string, amount: number): Promise<Order> {
  return orderFromDto(await apiRequest<OrderDto>('POST', `/orders/${encodeURIComponent(id)}/payments`, { amount }))
}

/** Sube una foto al pedido. El servidor la guarda y regresa el pedido con la foto nueva. */
export async function addPhoto(id: string, blob: Blob, kind: OrderPhoto['kind']): Promise<Order> {
  const path = `/orders/${encodeURIComponent(id)}/photos?kind=${kind}`
  return orderFromDto(await apiRequest<OrderDto>('POST', path, photoForm(blob)))
}

/** Quita la foto del pedido. El servidor también borra el archivo. */
export async function removePhoto(id: string, photoId: string): Promise<Order> {
  return orderFromDto(await apiRequest<OrderDto>('DELETE', `/orders/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`))
}

/** Lo que falta por cobrar en toda la pastelería: el total y los pedidos que lo forman. */
export async function getUnpaidOrders(): Promise<{ total: number; orders: Order[] }> {
  const response = await apiRequest<{ total: number; orders: OrderDto[] }>('GET', '/orders/unpaid')
  return { total: response.total, orders: response.orders.map(orderFromDto) }
}
