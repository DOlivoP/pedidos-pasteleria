import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductInput } from '../types/product'
import { requestLoginCode, verifyCode } from './authService'
import { createModel, getCatalog } from './catalogService'
import { getBlob } from './mock/photoStore'
import { uploadPhoto } from './photosService'
import { createProduct, deleteProduct, getProducts, updateProduct } from './productsService'
import { writeSession } from './session'

const jpeg = () => new Blob([new Uint8Array(4)], { type: 'image/jpeg' })

async function signIn(email = 'ana@ejemplo.com') {
  const { demoCode } = await requestLoginCode(email)
  await verifyCode(email, demoCode!)
}

function input(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    name: ' Galletas ',
    category: ' Postres ',
    description: '',
    photoId: null,
    basePrice: 25,
    visible: true,
    groups: [{ name: ' Decorado ', required: false, multiple: true, setsPrice: false, options: [{ name: 'Glaseado', price: 10 }] }],
    ...overrides,
  }
}

beforeEach(async () => {
  window.localStorage.clear()
  await signIn()
})

describe('productsService en modo muestra', () => {
  it('empieza con los productos de ejemplo', async () => {
    expect((await getProducts()).map((p) => p.name)).toEqual(['Pastel redondo', 'Pastel de plancha', 'Cupcakes'])
  })

  it('agrega un producto limpio, con ids en grupos y opciones', async () => {
    const product = await createProduct(input())
    expect(product).toMatchObject({ name: 'Galletas', category: 'Postres', groups: [{ name: 'Decorado' }] })
    expect(product.groups[0].id).toBeTruthy()
    expect(product.groups[0].options[0].id).toBeTruthy()
    expect((await getProducts()).at(-1)?.id).toBe(product.id)
  })

  it('al editar conserva los ids que ya existían', async () => {
    const product = await createProduct(input())
    const [group] = product.groups
    const updated = await updateProduct(product.id, {
      ...input(),
      groups: [{ ...group, options: [...group.options, { name: 'Chispas', price: 5 }] }],
    })
    expect(updated.groups[0].id).toBe(group.id)
    expect(updated.groups[0].options[0].id).toBe(group.options[0].id)
    expect(updated.groups[0].options).toHaveLength(2)
  })

  it('rechaza un id que no es del producto, como hace la API', async () => {
    const product = await createProduct(input())
    await expect(updateProduct(product.id, { ...input(), groups: [{ ...input().groups[0], id: 'de-otro' }] })).rejects.toThrow(
      'El producto cambió mientras lo editabas. Recarga y vuelve a intentarlo.',
    )
  })

  it('revisa las reglas de los grupos', async () => {
    const size = { name: 'Tamaño', required: true, multiple: false, setsPrice: true, options: [{ name: 'Chico', price: 400 }] }
    await expect(createProduct(input({ name: ' ' }))).rejects.toThrow('Escribe el nombre del producto.')
    await expect(createProduct(input({ groups: [size, { ...size, name: 'Otro' }] }))).rejects.toThrow('Solo un grupo puede definir el precio.')
    await expect(createProduct(input({ groups: [{ ...size, required: false }] }))).rejects.toThrow('El grupo que define el precio debe ser obligatorio y de una sola opción.')
    await expect(createProduct(input({ basePrice: 10.5 }))).rejects.toThrow('Los precios deben ser pesos enteros.')
    await expect(createProduct(input({ groups: [{ ...size, options: [] }] }))).rejects.toThrow('Cada grupo necesita al menos una opción.')
  })

  it('no deja dos productos con el mismo nombre', async () => {
    await expect(createProduct(input({ name: 'cupcakes' }))).rejects.toMatchObject({ code: 'conflict' })
  })

  it('solo la dueña cambia productos', async () => {
    await signIn('luis@ejemplo.com')
    expect(await getProducts()).toHaveLength(3)
    await expect(createProduct(input())).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('al borrar un producto se van su catálogo y las fotos', async () => {
    const product = await createProduct(input({ photoId: await uploadPhoto(jpeg()) }))
    const model = await createModel({ name: 'Con flores', description: '', photoId: await uploadPhoto(jpeg()), productId: product.id, optionIds: [], visible: true })
    await deleteProduct(product.id)
    expect(await getCatalog()).toEqual([])
    expect(await getBlob(product.photoId!)).toBeUndefined()
    expect(await getBlob(model.photoId)).toBeUndefined()
    expect((await getProducts()).map((p) => p.id)).not.toContain(product.id)
  })
})

describe('productsService con la API', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '/api')
    writeSession({ token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('lee los productos y cambia null por texto vacío', async () => {
    const dto = { id: 'p1', name: 'Pan', category: null, description: null, photoId: null, basePrice: 20, visible: true, groups: [] }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify([dto]), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    expect(await getProducts()).toEqual([{ ...dto, category: '', description: '' }])
  })

  it('manda el producto completo con PUT, ya limpio, y no manda uno inválido', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'p1', ...input(), groups: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(updateProduct('p1', input({ name: '' }))).rejects.toThrow('Escribe el nombre del producto.')
    expect(fetchMock).not.toHaveBeenCalled()

    await updateProduct('p1', input())
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/products/p1')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body)).toMatchObject({ name: 'Galletas', category: 'Postres', groups: [{ name: 'Decorado' }] })
  })
})
