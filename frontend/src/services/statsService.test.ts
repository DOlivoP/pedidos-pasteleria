import { beforeEach, describe, expect, it } from 'vitest'
import { requestLoginCode, verifyCode } from './authService'
import { getOrders } from './ordersService'
import { getStats } from './statsService'

async function signIn(email: string) {
  const { demoCode } = await requestLoginCode(email)
  return verifyCode(email, demoCode!)
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('statsService en modo muestra', () => {
  it('la dueña ve el Resumen de los pedidos de ejemplo', async () => {
    await signIn('ana@ejemplo.com')
    const today = new Date()
    const orders = await getOrders()
    const stats = await getStats('year', today)
    const expected = orders.filter((o) => o.status !== 'cancelled' && o.deliveryAt.getFullYear() === today.getFullYear())
    expect(stats.sales.count).toBe(expected.length)
    expect(stats.channels).toHaveLength(4)
  })

  it('el resto del equipo no lo puede ver, como en la API', async () => {
    await signIn('luis@ejemplo.com')
    await expect(getStats('week', new Date())).rejects.toMatchObject({ code: 'forbidden' })
  })
})
