import { describe, expect, it } from 'vitest'
import type { Order } from '../types/order'
import { todayGroups, upcomingGroups } from './orderGroups'
import { paymentError } from './payments'

/* Miércoles 16 de diciembre de 2026, a las 4:00 p. m. */
const now = new Date(2026, 11, 16, 16, 0)

let next = 0

function order(deliveryAt: Date, status: Order['status'] = 'pending'): Order {
  next += 1
  return {
    id: `p${next}`,
    customer: { name: `Cliente ${next}`, phone: '', channel: 'in-person' },
    lines: [],
    design: '',
    deliveryAt,
    delivery: { method: 'pickup' },
    totalPrice: 500,
    payments: [],
    photos: [],
    status,
    createdBy: { id: 'ana', name: 'Ana' },
    createdAt: new Date(2026, 11, 1),
    version: 0,
  }
}

const ids = (groups: { orders: Order[] }[]) => groups.map((g) => g.orders.map((o) => o.id))

describe('todayGroups', () => {
  it('separa los atrasados, los que faltan y los entregados, sin los cancelados', () => {
    const late = order(new Date(2026, 11, 16, 11, 0))
    const later = order(new Date(2026, 11, 16, 18, 0))
    const done = order(new Date(2026, 11, 16, 9, 0), 'delivered')
    const cancelled = order(new Date(2026, 11, 16, 12, 0), 'cancelled')
    const tomorrow = order(new Date(2026, 11, 17, 10, 0))

    const groups = todayGroups([later, done, cancelled, tomorrow, late], now)

    expect(groups.map((g) => g.title)).toEqual(['Atrasados', 'Por entregar', 'Entregados'])
    expect(groups[0]!.alert).toBe(true)
    expect(ids(groups)).toEqual([[late.id], [later.id], [done.id]])
  })

  it('no muestra grupos vacíos', () => {
    const groups = todayGroups([order(new Date(2026, 11, 16, 18, 0))], now)
    expect(groups.map((g) => g.title)).toEqual(['Por entregar'])
  })
})

describe('upcomingGroups', () => {
  it('agrupa por día los próximos 7 días, sin hoy ni los cancelados', () => {
    const today = order(new Date(2026, 11, 16, 18, 0))
    const tomorrowLate = order(new Date(2026, 11, 17, 17, 0))
    const tomorrowEarly = order(new Date(2026, 11, 17, 9, 0))
    const friday = order(new Date(2026, 11, 18, 12, 0))
    const cancelled = order(new Date(2026, 11, 18, 13, 0), 'cancelled')
    const lastDay = order(new Date(2026, 11, 23, 20, 0))
    const tooFar = order(new Date(2026, 11, 24, 9, 0))

    const groups = upcomingGroups([today, tomorrowLate, friday, cancelled, tomorrowEarly, lastDay, tooFar], now)

    expect(groups.map((g) => g.title)).toEqual(['Mañana, jueves 17', 'Viernes 18', 'Miércoles 23'])
    expect(ids(groups)).toEqual([[tomorrowEarly.id, tomorrowLate.id], [friday.id], [lastDay.id]])
  })
})

describe('paymentError', () => {
  it('pide un monto y no deja cobrar de más', () => {
    expect(paymentError(0, 300)).toBe('Escribe cuánto pagaron.')
    expect(paymentError(400, 300)).toBe('Es más de lo que falta ($300).')
    expect(paymentError(300, 300)).toBeUndefined()
  })
})
