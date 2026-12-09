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
    // Los pedidos guardados antes de la Fase 3 no traen decoración ni extras.
    decoration: dto.decoration ?? 'simple',
    extras: dto.extras ?? [],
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
    decoration: input.decoration,
    extras: input.extras,
    design: input.design,
    deliveryAt: input.deliveryAt.toISOString(),
    delivery: input.delivery,
    totalPrice: input.totalPrice,
  }
}
