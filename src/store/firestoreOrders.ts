import { Timestamp, type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore'
import type { Order, Payment } from '../types/order'

/*
  Firestore guarda las fechas como Timestamp, no como Date.
  Estas dos funciones traducen entre lo que usa la app y lo que guarda Firestore.
*/

export const ORDERS_COLLECTION = 'pedidos'

export function paymentToDoc(payment: Payment): DocumentData {
  return { ...payment, paidAt: Timestamp.fromDate(payment.paidAt) }
}

export function orderToDoc(order: Order): DocumentData {
  return {
    ...order,
    deliveryAt: Timestamp.fromDate(order.deliveryAt),
    createdAt: Timestamp.fromDate(order.createdAt),
    payments: order.payments.map(paymentToDoc),
  }
}

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate()
  if (value instanceof Date) return value
  return new Date(String(value))
}

export function orderFromDoc(snap: QueryDocumentSnapshot): Order {
  const data = snap.data()
  return {
    ...(data as Order),
    id: snap.id,
    deliveryAt: toDate(data.deliveryAt),
    createdAt: toDate(data.createdAt),
    payments: ((data.payments ?? []) as DocumentData[]).map((p) => ({ ...(p as Payment), paidAt: toDate(p.paidAt) })),
  }
}
