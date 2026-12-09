import type { Order } from '../types/order'

/*
  Por ahora los pedidos se guardan en el navegador del celular (localStorage).
  Esto significa que cada celular tiene su propia copia: lo que registra una persona
  no le aparece a otra. Cuando conectemos un servidor, solo cambia este archivo.
*/

const ORDERS_KEY = 'pedidos.pedidos.v1'
/** El día en que se crearon los pedidos de ejemplo ("2026-11-07"). */
const DAY_KEY = 'pedidos.pedidos.dia'
const USER_KEY = 'pedidos.usuario'

type StoredOrder = Omit<Order, 'deliveryAt' | 'createdAt' | 'payments'> & {
  deliveryAt: string
  createdAt: string
  payments: { amount: number; paidAt: string; receivedBy: string }[]
}

function revive(o: StoredOrder): Order {
  return {
    ...o,
    deliveryAt: new Date(o.deliveryAt),
    createdAt: new Date(o.createdAt),
    payments: o.payments.map((p) => ({ ...p, paidAt: new Date(p.paidAt) })),
  }
}

/**
 * Los pedidos de ejemplo se acomodan alrededor del día en que se crearon.
 * Si se crearon otro día, no se cargan: así la demo nunca amanece vacía.
 */
export function loadOrders(day: string): Order[] | undefined {
  try {
    if (window.localStorage.getItem(DAY_KEY) !== day) return undefined
    const raw = window.localStorage.getItem(ORDERS_KEY)
    if (!raw) return undefined
    return (JSON.parse(raw) as StoredOrder[]).map(revive)
  } catch {
    return undefined
  }
}

export function saveOrders(orders: Order[], day: string): void {
  try {
    // JSON convierte las fechas en texto ("2026-10-02T19:30:00.000Z"); revive() las regresa a Date.
    window.localStorage.setItem(ORDERS_KEY, JSON.stringify(orders))
    window.localStorage.setItem(DAY_KEY, day)
  } catch {
    // Sin espacio o almacenamiento bloqueado: la app sigue funcionando en memoria.
  }
}

export function loadUserId(): string | undefined {
  try {
    return window.localStorage.getItem(USER_KEY) ?? undefined
  } catch {
    return undefined
  }
}

export function saveUserId(id: string | undefined): void {
  try {
    if (id) window.localStorage.setItem(USER_KEY, id)
    else window.localStorage.removeItem(USER_KEY)
  } catch {
    // Ignorado: solo significa que volverá a pedir la contraseña.
  }
}
