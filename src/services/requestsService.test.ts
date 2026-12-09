import { beforeEach, describe, expect, it } from 'vitest'
import { brand } from '../config/brand'
import type { OrderRequestInput } from '../types/request'
import { addDays, startOfDay } from '../utils/dates'
import { logout, requestLoginCode, verifyCode } from './authService'
import { createOrder } from './ordersService'
import { getPublicShop, getRequests, rejectRequest, submitRequest } from './requestsService'

function sampleInput(overrides: Partial<OrderRequestInput> = {}): OrderRequestInput {
  const deliveryAt = addDays(startOfDay(new Date()), 3)
  deliveryAt.setHours(16)
  return {
    customer: { name: ' Cliente del link ', phone: '55 1111 2222' },
    items: [{ kind: 'cupcake', quantity: 12, flavor: 'Chocolate', filling: '' }],
    decoration: 'simple',
    extras: [],
    design: '',
    deliveryAt,
    delivery: { method: 'pickup' },
    ...overrides,
  }
}

async function signIn() {
  const { demoCode } = await requestLoginCode('ana@ejemplo.com')
  await verifyCode('ana@ejemplo.com', demoCode!)
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('requestsService, parte pública', () => {
  it('da el nombre y la lista de precios sin sesión', async () => {
    const shop = await getPublicShop(brand.slug)
    expect(shop.name).toBe(brand.name)
    expect(shop.priceList.cupcake).toBeGreaterThan(0)
  })

  it('no encuentra un link que no existe', async () => {
    await expect(getPublicShop('otra-pasteleria')).rejects.toMatchObject({ code: 'not-found' })
  })

  it('el cliente manda una solicitud sin sesión y el precio lo calcula el servicio', async () => {
    const { id } = await submitRequest(brand.slug, sampleInput())
    await signIn()
    const request = (await getRequests()).find((r) => r.id === id)!
    expect(request.status).toBe('new')
    expect(request.customer.name).toBe('Cliente del link')
    expect(request.estimatedPrice).toBe(12 * 30)
  })

  it('pide teléfono a 10 dígitos y entrega a partir de mañana', async () => {
    await expect(submitRequest(brand.slug, sampleInput({ customer: { name: 'A', phone: '123' } }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(submitRequest(brand.slug, sampleInput({ deliveryAt: new Date() }))).rejects.toMatchObject({
      message: 'La entrega debe ser a partir de mañana.',
    })
  })
})

describe('requestsService, bandeja', () => {
  beforeEach(signIn)

  it('pide sesión para ver la bandeja', async () => {
    logout()
    await expect(getRequests()).rejects.toMatchObject({ code: 'unauthorized' })
  })

  it('muestra primero las nuevas', async () => {
    const requests = await getRequests()
    const firstReviewed = requests.findIndex((r) => r.status !== 'new')
    expect(requests.slice(firstReviewed).every((r) => r.status !== 'new')).toBe(true)
  })

  it('rechaza una solicitud nueva y no deja revisarla otra vez', async () => {
    const { id } = await submitRequest(brand.slug, sampleInput())
    const rejected = await rejectRequest(id)
    expect(rejected.status).toBe('rejected')
    expect(rejected.reviewedBy?.id).toBe('ana')
    await expect(rejectRequest(id)).rejects.toMatchObject({ code: 'conflict' })
  })

  it('al crear el pedido desde la solicitud, la marca como aceptada y los enlaza', async () => {
    const input = sampleInput()
    const { id } = await submitRequest(brand.slug, input)
    const order = await createOrder({
      ...input,
      customer: { ...input.customer, channel: 'link' },
      totalPrice: 360,
      deposit: 100,
      requestId: id,
    })
    const request = (await getRequests()).find((r) => r.id === id)!
    expect(request.status).toBe('accepted')
    expect(request.orderId).toBe(order.id)
    // Una solicitud ya aceptada no puede volverse otro pedido.
    await expect(createOrder({ ...input, customer: { ...input.customer, channel: 'link' }, totalPrice: 360, deposit: 0, requestId: id })).rejects.toMatchObject({
      code: 'conflict',
    })
  })
})
