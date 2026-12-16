import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { brand } from '../config/brand'
import type { LineInput } from '../types/order'
import type { OrderRequestInput } from '../types/request'
import { addDays, startOfDay } from '../utils/dates'
import { logout, requestLoginCode, verifyCode } from './authService'
import { createModel } from './catalogService'
import { createOrder } from './ordersService'
import { readStoredProducts, updateProduct } from './productsService'
import { uploadPhoto, uploadPublicPhoto } from './photosService'
import { getPublicShop, getRequests, rejectRequest, submitRequest } from './requestsService'
import { writeSession } from './session'

/** Una docena de cupcakes de chocolate: $30 la pieza, el chocolate no cuesta más. */
function cupcakes(quantity = 12): LineInput {
  const product = readStoredProducts().find((p) => p.name === 'Cupcakes')!
  const chocolate = product.groups[0].options.find((o) => o.name === 'Chocolate')!
  return { productId: product.id, quantity, optionIds: [chocolate.id] }
}

function sampleInput(overrides: Partial<OrderRequestInput> = {}): OrderRequestInput {
  const deliveryAt = addDays(startOfDay(new Date()), 3)
  deliveryAt.setHours(16)
  return {
    customer: { name: ' Cliente del link ', phone: '55 1111 2222' },
    lines: [cupcakes()],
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
  it('da el nombre, los productos y el envío sin sesión', async () => {
    const shop = await getPublicShop(brand.slug)
    expect(shop.name).toBe(brand.name)
    expect(shop.products.length).toBeGreaterThan(0)
    expect(shop.deliveryFee).toBe(80)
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
    expect(request.lines).toEqual([
      { productId: expect.any(String), productName: 'Cupcakes', quantity: 12, unitPrice: 30, options: [expect.objectContaining({ group: 'Sabor', name: 'Chocolate' })] },
    ])
  })

  it('a domicilio, el precio aproximado suma el envío', async () => {
    const { id } = await submitRequest(brand.slug, sampleInput({ delivery: { method: 'delivery', address: 'Calle 1' } }))
    await signIn()
    expect((await getRequests()).find((r) => r.id === id)?.estimatedPrice).toBe(12 * 30 + 80)
  })

  it('no deja pedir un producto oculto ni uno sin productos', async () => {
    await expect(submitRequest(brand.slug, sampleInput({ lines: [] }))).rejects.toMatchObject({ message: 'Escoge al menos un producto.' })
    await signIn()
    const product = readStoredProducts().find((p) => p.name === 'Cupcakes')!
    await updateProduct(product.id, { ...product, visible: false })
    logout()
    await expect(submitRequest(brand.slug, sampleInput())).rejects.toMatchObject({ message: 'Uno de los productos ya no está disponible. Recarga la página.' })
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
      lines: [cupcakes()],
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

describe('requestsService con catálogo y fotos', () => {
  beforeEach(signIn)

  async function model(visible = true) {
    const photoId = await uploadPhoto(new Blob([new Uint8Array(3)], { type: 'image/jpeg' }))
    return createModel({ name: 'Flores', description: '', photoId, productId: readStoredProducts()[0].id, optionIds: [], visible })
  }

  it('el link muestra solo los modelos visibles, con los productos para describirlos', async () => {
    await model()
    await model(false)
    const shop = await getPublicShop(brand.slug)
    expect(shop.catalog).toHaveLength(1)
    expect(shop.products.map((p) => p.name)).toEqual(['Pastel redondo', 'Pastel de plancha', 'Cupcakes'])
  })

  it('guarda el modelo elegido con el nombre del servidor y rechaza uno oculto', async () => {
    const shown = await model()
    const hidden = await model(false)
    const { id } = await submitRequest(brand.slug, sampleInput({ modelId: shown.id }))
    expect((await getRequests()).find((r) => r.id === id)?.modelName).toBe('Flores')
    await expect(submitRequest(brand.slug, sampleInput({ modelId: hidden.id }))).rejects.toMatchObject({ code: 'invalid' })
  })

  it('al aceptar, el pedido se queda con copias de la foto del cliente y la del modelo', async () => {
    const m = await model()
    const referencePhotoId = await uploadPublicPhoto(brand.slug, new Blob([new Uint8Array(7)], { type: 'image/jpeg' }))
    const input = sampleInput({ modelId: m.id, referencePhotoId })
    const { id } = await submitRequest(brand.slug, input)
    const order = await createOrder({ ...input, customer: { ...input.customer, channel: 'link' }, totalPrice: 500, deposit: 0, requestId: id })
    expect(order.photos.map((p) => p.kind)).toEqual(['reference', 'reference'])
    expect(order.photos.map((p) => p.id)).not.toContain(referencePhotoId)
    expect(order.photos.map((p) => p.id)).not.toContain(m.photoId)
  })
})

describe('requestsService con la API', () => {
  function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }

  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '/api')
    writeSession({ token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('manda la solicitud al link público sin el token de la pastelería', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, { id: 'r1' }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(submitRequest('dona-lupe', sampleInput())).resolves.toEqual({ id: 'r1' })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/public/shops/dona-lupe/requests')
    expect(init.headers.Authorization).toBeUndefined()
    expect(typeof JSON.parse(init.body).deliveryAt).toBe('string')
  })

  it('revisa los datos antes de llamar a la API', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(submitRequest('dona-lupe', sampleInput({ customer: { name: 'Ana', phone: '55 12' } }))).rejects.toThrow('Escribe tu WhatsApp a 10 dígitos.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('convierte las fechas de la bandeja', async () => {
    const dto = {
      ...sampleInput(),
      id: 'r1',
      deliveryAt: '2026-12-20T18:00:00Z',
      estimatedPrice: 360,
      status: 'new',
      createdAt: '2026-12-10T18:00:00Z',
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, [dto])))

    const [request] = await getRequests()

    expect(request.deliveryAt).toBeInstanceOf(Date)
    expect(request.createdAt.toISOString()).toBe('2026-12-10T18:00:00.000Z')
  })

  it('un 409 de la API llega como conflicto con su mensaje', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(409, { status: 409, detail: 'Esta solicitud ya se revisó.' })))

    await expect(rejectRequest('r1')).rejects.toMatchObject({ code: 'conflict', message: 'Esta solicitud ya se revisó.' })
  })
})
