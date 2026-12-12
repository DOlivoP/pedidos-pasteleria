import type { OrderRequest, OrderRequestInput } from '../types/request'
import type { Order, OrderInput, Payment } from '../types/order'

/*
  DTOs: la forma exacta del JSON que viajará entre la app y la API.
  La única diferencia con los tipos de la app es que JSON no tiene fechas:
  viajan como texto ISO 8601 ("2026-12-08T19:30:00.000Z").
  Estas funciones traducen en los dos sentidos.
*/

export type PaymentDto = Omit<Payment, 'paidAt'> & { paidAt: string }

export type OrderDto = Omit<Order, 'deliveryAt' | 'createdAt' | 'payments'> & {
  deliveryAt: string
  createdAt: string
  payments: PaymentDto[]
}

export type OrderInputDto = Omit<OrderInput, 'deliveryAt'> & { deliveryAt: string }

export function paymentFromDto(dto: PaymentDto): Payment {
  return { ...dto, paidAt: new Date(dto.paidAt) }
}

export function paymentToDto(payment: Payment): PaymentDto {
  return { ...payment, paidAt: payment.paidAt.toISOString() }
}

export function orderFromDto(dto: OrderDto): Order {
  return {
    ...dto,
    // El modo muestra puede tener guardados pasteles individuales, que la app ya no maneja.
    items: dto.items.filter((item) => item.kind === 'cake' || item.kind === 'cupcake'),
    // Los pedidos guardados antes de la Fase 3 no traen extras.
    extras: dto.extras ?? [],
    // Ni los de antes de la Fase 5 traen fotos.
    photos: dto.photos ?? [],
    // Ni los de antes de la Fase 9 traen versión.
    version: dto.version ?? 0,
    deliveryAt: new Date(dto.deliveryAt),
    createdAt: new Date(dto.createdAt),
    payments: dto.payments.map(paymentFromDto),
  }
}

export function orderToDto(order: Order): OrderDto {
  return {
    ...order,
    deliveryAt: order.deliveryAt.toISOString(),
    createdAt: order.createdAt.toISOString(),
    payments: order.payments.map(paymentToDto),
  }
}

export function orderInputToDto(input: OrderInput): OrderInputDto {
  return {
    customer: input.customer,
    items: input.items,
    extras: input.extras,
    design: input.design,
    deliveryAt: input.deliveryAt.toISOString(),
    delivery: input.delivery,
    totalPrice: input.totalPrice,
  }
}

export type OrderRequestDto = Omit<OrderRequest, 'deliveryAt' | 'createdAt' | 'reviewedAt'> & {
  deliveryAt: string
  createdAt: string
  reviewedAt?: string
}

export type OrderRequestInputDto = Omit<OrderRequestInput, 'deliveryAt'> & { deliveryAt: string }

export function requestFromDto(dto: OrderRequestDto): OrderRequest {
  return {
    ...dto,
    deliveryAt: new Date(dto.deliveryAt),
    createdAt: new Date(dto.createdAt),
    reviewedAt: dto.reviewedAt ? new Date(dto.reviewedAt) : undefined,
  }
}

export function requestToDto(request: OrderRequest): OrderRequestDto {
  return {
    ...request,
    deliveryAt: request.deliveryAt.toISOString(),
    createdAt: request.createdAt.toISOString(),
    reviewedAt: request.reviewedAt?.toISOString(),
  }
}
