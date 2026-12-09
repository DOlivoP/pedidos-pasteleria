import { beforeEach, describe, expect, it } from 'vitest'
import type { CreateOrderInput } from '../types/order'
import { logout, requestLoginCode, verifyCode } from './authService'
import { addPayment, createOrder, getOrder, getOrders, updateOrder, updateOrderStatus } from './ordersService'

function sampleInput(overrides: Partial<CreateOrderInput> = {}): CreateOrderInput {
  return {
    customer: { name: 'Cliente de prueba', phone: '55 123 4567', channel: 'whatsapp' },
    items: [{ kind: 'cake', people: 20, shape: 'round', tiers: [{ flavor: 'Vainilla', filling: 'Fresa' }] }],
    design: 'Letrero "Feliz cumpleaños"',
    deliveryAt: new Date('2030-05-10T18:00:00Z'),
    delivery: { method: 'pickup' },
    totalPrice: 900,
    deposit: 0,
    ...overrides,
  }
}

beforeEach(async () => {
  window.localStorage.clear()
  const { demoCode } = await requestLoginCode('ana@ejemplo.com')
  await verifyCode('ana@ejemplo.com', demoCode!)
})

describe('ordersService', () => {
  it('la primera vez carga pedidos de ejemplo', async () => {
    const orders = await getOrders()
    expect(orders.length).toBeGreaterThan(0)
    expect(orders[0].deliveryAt).toBeInstanceOf(Date)
  })

  it('crea un pedido pendiente, registrado por quien tiene la sesión', async () => {
    const created = await createOrder(sampleInput())
    expect(created.id).toBeTruthy()
    expect(created.status).toBe('pending')
    expect(created.createdBy.id).toBe('ana')
    expect(created.payments).toEqual([])
    expect(await getOrder(created.id)).toEqual(created)
  })

  it('registra el anticipo como primer pago', async () => {
    const created = await createOrder(sampleInput({ deposit: 300 }))
    expect(created.payments).toHaveLength(1)
    expect(created.payments[0]).toMatchObject({ amount: 300, receivedBy: { id: 'ana' } })
  })

  it('guarda los pedidos aunque se recargue la página', async () => {
    const created = await createOrder(sampleInput())
    const all = await getOrders()
    expect(all.some((o) => o.id === created.id)).toBe(true)
  })

  it('edita un pedido sin tocar pagos ni estado', async () => {
    const created = await createOrder(sampleInput({ deposit: 200 }))
    const updated = await updateOrder(created.id, { ...sampleInput(), totalPrice: 1200, design: 'Sin decoración' })
    expect(updated.totalPrice).toBe(1200)
    expect(updated.design).toBe('Sin decoración')
    expect(updated.payments).toEqual(created.payments)
    expect(updated.createdBy).toEqual(created.createdBy)
  })

  it('cambia el estado', async () => {
    const created = await createOrder(sampleInput())
    expect((await updateOrderStatus(created.id, 'delivered')).status).toBe('delivered')
    expect((await getOrder(created.id)).status).toBe('delivered')
  })

  it('agrega pagos', async () => {
    const created = await createOrder(sampleInput({ deposit: 100 }))
    const updated = await addPayment(created.id, 250)
    expect(updated.payments.map((p) => p.amount)).toEqual([100, 250])
  })

  it('rechaza datos inválidos', async () => {
    await expect(createOrder(sampleInput({ totalPrice: 0 }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(createOrder(sampleInput({ items: [] }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(createOrder(sampleInput({ delivery: { method: 'delivery', address: ' ' } }))).rejects.toMatchObject({ code: 'invalid' })
    const created = await createOrder(sampleInput())
    await expect(addPayment(created.id, 0)).rejects.toMatchObject({ code: 'invalid' })
  })

  it('avisa si el pedido no existe', async () => {
    await expect(getOrder('no-existe')).rejects.toMatchObject({ code: 'not-found' })
    await expect(updateOrderStatus('no-existe', 'delivered')).rejects.toMatchObject({ code: 'not-found' })
  })

  it('no deja guardar sin sesión', async () => {
    await logout()
    await expect(createOrder(sampleInput())).rejects.toMatchObject({ code: 'unauthorized' })
  })
})
