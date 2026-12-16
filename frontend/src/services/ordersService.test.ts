import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreateOrderInput, LineInput } from '../types/order'
import { getBlob } from './mock/photoStore'
import { readStoredProducts, updateProduct } from './productsService'
import { logout, requestLoginCode, verifyCode } from './authService'
import { writeSession } from './session'
import { addOrderPhoto, addPayment, createOrder, getOrder, getOrders, getOrdersBetween, getUnpaidOrders, searchOrders, updateOrder, updateOrderStatus, removeOrderPhoto } from './ordersService'

/** El pastel redondo de ejemplo con las opciones que se pidan por nombre, como "20 personas". */
function cakeLine(optionNames: string[], quantity = 1): LineInput {
  const product = readStoredProducts().find((p) => p.name === 'Pastel redondo')!
  const optionIds = product.groups.flatMap((g) => g.options.filter((o) => optionNames.includes(o.name)).map((o) => o.id))
  return { productId: product.id, quantity, optionIds }
}

function sampleInput(overrides: Partial<CreateOrderInput> = {}): CreateOrderInput {
  return {
    customer: { name: 'Cliente de prueba', phone: '55 123 4567', channel: 'whatsapp' },
    lines: [cakeLine(['20 personas', 'Vainilla', 'Fresa'])],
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
  it('arma cada renglón con el nombre y los precios del producto', async () => {
    const created = await createOrder(sampleInput({ lines: [cakeLine(['20 personas', 'Chocolate', 'Topper', 'Velas'], 2)] }))
    expect(created.lines).toHaveLength(1)
    const [line] = created.lines
    expect(line).toMatchObject({ productName: 'Pastel redondo', quantity: 2, unitPrice: 20 * 45 + 80 + 30 })
    expect(line.options.map((o) => `${o.group}: ${o.name}`)).toEqual(['Tamaño: 20 personas', 'Sabor del pan: Chocolate', 'Extras: Topper', 'Extras: Velas'])
  })

  it('rechaza renglones que no cumplen con el producto, con el mismo mensaje que la API', async () => {
    await expect(createOrder(sampleInput({ lines: [cakeLine(['Chocolate'])] }))).rejects.toMatchObject({ message: 'En Pastel redondo falta escoger Tamaño.' })
    await expect(createOrder(sampleInput({ lines: [cakeLine(['20 personas', '30 personas'])] }))).rejects.toMatchObject({
      message: 'En Pastel redondo solo se escoge una opción de Tamaño.',
    })
    await expect(createOrder(sampleInput({ lines: [{ ...cakeLine(['20 personas']), optionIds: ['no-existe'] }] }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(createOrder(sampleInput({ lines: [{ productId: 'no-existe', quantity: 1, optionIds: [] }] }))).rejects.toMatchObject({
      message: 'Uno de los productos ya no existe. Recarga y vuelve a intentarlo.',
    })
    await expect(createOrder(sampleInput({ lines: [cakeLine(['20 personas'], 0)] }))).rejects.toMatchObject({ code: 'invalid' })
  })

  it('al editar, un renglón conservado guarda su precio aunque el producto haya subido', async () => {
    const created = await createOrder(sampleInput({ lines: [cakeLine(['20 personas']), cakeLine(['10 personas'])] }))
    const product = readStoredProducts().find((p) => p.name === 'Pastel redondo')!
    await updateProduct(product.id, {
      ...product,
      groups: product.groups.map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, price: o.price + 100 })) })),
    })

    const [kept, changed] = created.lines
    const updated = await updateOrder(created.id, { ...sampleInput(), lines: [{ keepLineId: kept.id }, cakeLine(['10 personas'], 3)] }, created.version)
    expect(updated.lines[0]).toEqual(kept)
    expect(updated.lines[1].id).not.toBe(changed.id)
    expect(updated.lines[1]).toMatchObject({ quantity: 3, unitPrice: 10 * 45 + 100 })
  })

  it('no acepta renglones conservados repetidos ni de otro pedido', async () => {
    const created = await createOrder(sampleInput())
    const other = await createOrder(sampleInput())
    const keep = { keepLineId: created.lines[0].id }
    await expect(updateOrder(created.id, { ...sampleInput(), lines: [keep, keep] }, created.version)).rejects.toMatchObject({ message: 'Un renglón viene repetido.' })
    await expect(updateOrder(created.id, { ...sampleInput(), lines: [{ keepLineId: other.lines[0].id }] }, created.version)).rejects.toMatchObject({
      message: 'Uno de los renglones ya no es de este pedido. Recárgalo y vuelve a intentarlo.',
    })
  })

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
    const all = await getOrdersBetween({ from: new Date('2030-05-10T00:00:00Z'), to: new Date('2030-05-11T00:00:00Z') })
    expect(all.some((o) => o.id === created.id)).toBe(true)
  })

  it('al abrir solo trae de 90 días atrás a un año adelante, como la API', async () => {
    const far = await createOrder(sampleInput())
    const all = await getOrders()
    expect(all.some((o) => o.id === far.id)).toBe(false)
    expect(await getOrder(far.id)).toMatchObject({ id: far.id })
  })

  it('suma lo que falta por cobrar de los pedidos pendientes, como el backend', async () => {
    const before = await getUnpaidOrders()
    // Debe $600: costó $900 y dejó $300.
    const owing = await createOrder(sampleInput({ deposit: 300 }))
    // De hace años, nunca marcado entregado y sin anticipo: debe los $900 y sale primero.
    const old = await createOrder(sampleInput({ deliveryAt: new Date('2024-12-20T18:00:00Z') }))
    const paid = await createOrder(sampleInput({ deposit: 900 }))
    const delivered = await updateOrderStatus((await createOrder(sampleInput({ deposit: 900 }))).id, 'delivered')
    const cancelled = await updateOrderStatus((await createOrder(sampleInput())).id, 'cancelled')

    const after = await getUnpaidOrders()
    expect(after.total).toBe(before.total + 600 + 900)
    expect(after.orders[0].id).toBe(old.id)
    const ids = after.orders.map((o) => o.id)
    expect(ids).toContain(owing.id)
    expect(ids).not.toContain(paid.id)
    expect(ids).not.toContain(delivered.id)
    expect(ids).not.toContain(cancelled.id)
  })

  it('busca en todos los pedidos por nombre sin acentos o por parte del teléfono', async () => {
    const old = await createOrder(sampleInput({ customer: { name: 'Zoé Prueba', phone: '55 1122 3344', channel: 'whatsapp' }, deliveryAt: new Date('2024-12-20T18:00:00Z') }))
    const recent = await createOrder(sampleInput({ customer: { name: 'Zoé Prueba', phone: '55 1122 3344', channel: 'whatsapp' } }))
    const byName = await searchOrders('ZOE PRUEBA')
    expect(byName.map((o) => o.id)).toEqual([recent.id, old.id])
    const byPhone = await searchOrders('1122 33')
    expect(byPhone.map((o) => o.id)).toEqual([recent.id, old.id])
    await expect(searchOrders(' a ')).rejects.toMatchObject({ code: 'invalid' })
  })

  it('edita un pedido sin tocar pagos ni estado', async () => {
    const created = await createOrder(sampleInput({ deposit: 200 }))
    const updated = await updateOrder(created.id, { ...sampleInput(), totalPrice: 1200, design: 'Sin decoración' }, created.version)
    expect(updated.totalPrice).toBe(1200)
    expect(updated.design).toBe('Sin decoración')
    expect(updated.payments).toEqual(created.payments)
    expect(updated.createdBy).toEqual(created.createdBy)
  })

  it('cambia el estado', async () => {
    const created = await createOrder(sampleInput({ deposit: 900 }))
    expect((await updateOrderStatus(created.id, 'delivered')).status).toBe('delivered')
    expect((await getOrder(created.id)).status).toBe('delivered')
  })

  it('no deja entregar un pedido que todavía debe, como el backend', async () => {
    const created = await createOrder(sampleInput({ deposit: 300 }))
    await expect(updateOrderStatus(created.id, 'delivered')).rejects.toMatchObject({ code: 'invalid', message: expect.stringContaining('Falta cobrar $600') })
    await addPayment(created.id, 600)
    expect((await updateOrderStatus(created.id, 'delivered')).status).toBe('delivered')
  })

  it('agrega pagos', async () => {
    const created = await createOrder(sampleInput({ deposit: 100 }))
    const updated = await addPayment(created.id, 250)
    expect(updated.payments.map((p) => p.amount)).toEqual([100, 250])
  })

  it('rechaza datos inválidos', async () => {
    await expect(createOrder(sampleInput({ totalPrice: 0 }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(createOrder(sampleInput({ lines: [] }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(createOrder(sampleInput({ delivery: { method: 'delivery', address: ' ' } }))).rejects.toMatchObject({ code: 'invalid' })
    const created = await createOrder(sampleInput())
    await expect(addPayment(created.id, 0)).rejects.toMatchObject({ code: 'invalid' })
  })

  it('no acepta pagos mayores a lo que falta', async () => {
    const created = await createOrder(sampleInput({ totalPrice: 900, deposit: 300 }))
    await expect(addPayment(created.id, 601)).rejects.toMatchObject({ code: 'invalid', message: 'Es más de lo que falta ($600).' })
    const paidOff = await addPayment(created.id, 600)
    expect(paidOff.payments.map((p) => p.amount)).toEqual([300, 600])
    await expect(addPayment(created.id, 1)).rejects.toMatchObject({ code: 'invalid' })
  })

  it('no acepta un anticipo mayor al precio', async () => {
    await expect(createOrder(sampleInput({ totalPrice: 900, deposit: 1000 }))).rejects.toMatchObject({ code: 'invalid' })
  })

  it('no deja bajar el precio por debajo de lo ya pagado', async () => {
    const created = await createOrder(sampleInput({ totalPrice: 900, deposit: 500 }))
    await expect(updateOrder(created.id, sampleInput({ totalPrice: 400 }), created.version)).rejects.toMatchObject({ code: 'invalid' })
    const updated = await updateOrder(created.id, sampleInput({ totalPrice: 500 }), created.version)
    expect(updated.totalPrice).toBe(500)
  })

  it('rechaza editar con una versión vieja, como la API', async () => {
    const created = await createOrder(sampleInput())
    const updated = await updateOrder(created.id, sampleInput({ design: 'Primer cambio' }), created.version)
    expect(updated.version).toBe(created.version + 1)
    await expect(updateOrder(created.id, sampleInput({ design: 'Segundo cambio' }), created.version)).rejects.toMatchObject({ code: 'conflict' })
  })

  it('avisa si el pedido no existe', async () => {
    await expect(getOrder('no-existe')).rejects.toMatchObject({ code: 'not-found' })
    await expect(updateOrderStatus('no-existe', 'delivered')).rejects.toMatchObject({ code: 'not-found' })
  })

  it('no deja guardar sin sesión', async () => {
    await logout()
    await expect(createOrder(sampleInput())).rejects.toMatchObject({ code: 'unauthorized' })
    await expect(getOrders()).rejects.toMatchObject({ code: 'unauthorized' })
  })
})

describe('fotos del pedido', () => {
  it('agrega y quita fotos, y al quitarla borra el archivo', async () => {
    const order = await createOrder(sampleInput())
    const withPhoto = await addOrderPhoto(order.id, new Blob([new Uint8Array(3)], { type: 'image/jpeg' }), 'finished')
    expect(withPhoto.photos).toHaveLength(1)
    const [photo] = withPhoto.photos
    expect(photo.kind).toBe('finished')
    const without = await removeOrderPhoto(order.id, photo.id)
    expect(without.photos).toEqual([])
    expect(await getBlob(photo.id)).toBeUndefined()
  })
})

it('no sube la foto si el pedido no existe', async () => {
  const before = await countPhotos()
  await expect(addOrderPhoto('no-existe', new Blob([new Uint8Array(3)], { type: 'image/jpeg' }), 'finished')).rejects.toMatchObject({ code: 'not-found' })
  expect(await countPhotos()).toBe(before)
})

/** Cuántas fotos hay guardadas en IndexedDB. */
function countPhotos(): Promise<number> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('pedidos-fotos')
    // Si la base todavía no existe, se cancela para no crearla vacía: no hay fotos.
    open.onupgradeneeded = () => open.transaction?.abort()
    open.onerror = () => (open.error?.name === 'AbortError' ? resolve(0) : reject(open.error))
    open.onsuccess = () => {
      const db = open.result
      const count = db.transaction('photos').objectStore('photos').count()
      count.onsuccess = () => {
        db.close()
        resolve(count.result)
      }
      count.onerror = () => reject(count.error)
    }
  })
}

describe('ordersService con la API', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('aceptar una solicitud es un solo POST con requestId', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    writeSession({ token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } })
    // La respuesta no importa aquí: solo se revisa lo que se mandó.
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 500 }))
    vi.stubGlobal('fetch', fetchMock)

    await createOrder(sampleInput({ requestId: 'r1' })).catch(() => {})

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/orders')
    expect(JSON.parse(init.body).requestId).toBe('r1')
  })
})

describe('fotos del pedido con la API', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('sube la foto al pedido con su tipo, y la quita con DELETE', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    writeSession({ token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } })
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 500 }))
    vi.stubGlobal('fetch', fetchMock)

    await addOrderPhoto('o1', new Blob(['x'], { type: 'image/jpeg' }), 'finished').catch(() => {})
    await removeOrderPhoto('o1', 'f1').catch(() => {})

    expect(fetchMock.mock.calls[0][0]).toBe('/api/orders/o1/photos?kind=finished')
    expect(fetchMock.mock.calls[0][1].body).toBeInstanceOf(FormData)
    expect(fetchMock.mock.calls[1][0]).toBe('/api/orders/o1/photos/f1')
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE')
  })
})
