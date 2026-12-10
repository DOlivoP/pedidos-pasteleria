import type { Order } from '../types/order'

/** Suma de los pagos. Puede pasar del precio en pedidos viejos guardados antes de validar los pagos. */
export function totalPaid(order: Order): number {
  return order.payments.reduce((acc, payment) => acc + payment.amount, 0)
}

export function formatPrice(amount: number): string {
  return '$' + amount.toLocaleString('es-MX')
}

export type PaymentStatus = 'unpaid' | 'deposit' | 'paid'

export type PaymentSummary = {
    status: PaymentStatus
    remaining: number
}

export function getPaymentSummary(order: Order): PaymentSummary {
    const totalPaid = order.payments.reduce((acc, payment) => acc + payment.amount, 0)
    const remaining = Math.max(0, order.totalPrice - totalPaid)

    let status: PaymentStatus
    if (totalPaid === 0) {
        status = 'unpaid'
    } else if (totalPaid < order.totalPrice) {
        status = 'deposit'
    } else {
        status = 'paid'
    }

    return { status, remaining }
}