import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CatalogModelInput } from '../types/catalog'
import { requestLoginCode, verifyCode } from './authService'
import { createModel, deleteModel, getCatalog, moveModel, readVisibleCatalog, updateModel } from './catalogService'
import { getBlob } from './mock/photoStore'
import { readStoredProducts } from './productsService'
import { uploadPhoto } from './photosService'
import { writeSession } from './session'

/** El Pastel redondo de ejemplo: Tamaño, Sabor del pan, Relleno y Extras. */
const cake = () => readStoredProducts()[0]

const jpeg = () => new Blob([new Uint8Array(4)], { type: 'image/jpeg' })

async function input(overrides: Partial<CatalogModelInput> = {}): Promise<CatalogModelInput> {
  return {
    name: ' Pastel de flores ',
    description: 'Betún blanco con flores.',
    photoId: await uploadPhoto(jpeg()),
    productId: cake().id,
    optionIds: [cake().groups[1].options[0].id],
    visible: true,
    ...overrides,
  }
}

beforeEach(async () => {
  window.localStorage.clear()
  const { demoCode } = await requestLoginCode('ana@ejemplo.com')
  await verifyCode('ana@ejemplo.com', demoCode!)
})

describe('catalogService', () => {
  it('empieza vacío y guarda modelos en orden', async () => {
    expect(await getCatalog()).toEqual([])
    const a = await createModel(await input())
    const b = await createModel(await input({ name: 'Otro' }))
    expect(a.name).toBe('Pastel de flores')
    expect((await getCatalog()).map((m) => m.id)).toEqual([a.id, b.id])
  })

  it('pide nombre y foto', async () => {
    await expect(createModel(await input({ name: ' ' }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(createModel(await input({ photoId: '' }))).rejects.toMatchObject({ message: 'Agrega una foto del modelo.' })
  })

  it('pide un producto que exista y opciones de ese producto', async () => {
    await expect(createModel(await input({ productId: 'otro' }))).rejects.toThrow('Ese producto ya no existe. Recarga y vuelve a intentarlo.')
    const cupcakeOption = readStoredProducts()[2].groups[0].options[0].id
    await expect(createModel(await input({ optionIds: [cupcakeOption] }))).rejects.toThrow('Una de las opciones ya no existe en Pastel redondo.')
    const [small, big] = cake().groups[0].options
    await expect(createModel(await input({ optionIds: [small.id, big.id] }))).rejects.toThrow('En Pastel redondo solo se escoge una opción de Tamaño.')
  })

  it('puede dejar el tamaño sin escoger y guarda las opciones en el orden de los grupos', async () => {
    const [, flavors, fillings] = cake().groups
    const model = await createModel(await input({ optionIds: [fillings.options[0].id, flavors.options[1].id] }))
    expect(model.optionIds).toEqual([flavors.options[1].id, fillings.options[0].id])
  })

  it('el link solo ve los modelos visibles de productos visibles', async () => {
    await createModel(await input())
    await createModel(await input({ name: 'Oculto', visible: false }))
    await createModel(await input({ name: 'De cupcakes', productId: readStoredProducts()[2].id, optionIds: [] }))
    expect(readVisibleCatalog().map((m) => m.name)).toEqual(['Pastel de flores', 'De cupcakes'])
    const products = readStoredProducts()
    window.localStorage.setItem('pedidos.products.v1', JSON.stringify(products.map((p, i) => (i === 2 ? { ...p, visible: false } : p))))
    expect(readVisibleCatalog().map((m) => m.name)).toEqual(['Pastel de flores'])
  })

  it('al cambiar la foto o borrar el modelo, borra la foto que ya nadie usa', async () => {
    const first = await input()
    const model = await createModel(first)
    const newPhoto = await uploadPhoto(jpeg())
    await updateModel(model.id, { ...first, photoId: newPhoto })
    expect(await getBlob(first.photoId)).toBeUndefined()
    await deleteModel(model.id)
    expect(await getBlob(newPhoto)).toBeUndefined()
    expect(await getCatalog()).toEqual([])
  })

  it('sube y baja modelos sin salirse de la lista', async () => {
    const a = await createModel(await input({ name: 'A' }))
    const b = await createModel(await input({ name: 'B' }))
    expect((await moveModel(b.id, -1)).map((m) => m.name)).toEqual(['B', 'A'])
    expect((await moveModel(b.id, -1)).map((m) => m.name)).toEqual(['B', 'A'])
    expect((await moveModel(a.id, -1)).map((m) => m.name)).toEqual(['A', 'B'])
  })
})

describe('catalogService con la API', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '/api')
    writeSession({ token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('revisa el modelo antes de mandarlo y manda los datos limpios', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 201, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const model: CatalogModelInput = {
      name: ' Pastel de flores ',
      description: '',
      photoId: 'f1',
      productId: 'p1',
      optionIds: ['o1'],
      visible: true,
    }

    await expect(createModel({ ...model, name: '  ' })).rejects.toThrow('Escribe el nombre del modelo.')
    expect(fetchMock).not.toHaveBeenCalled()

    await createModel(model)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/catalog')
    expect(JSON.parse(init.body)).toMatchObject({ name: 'Pastel de flores', productId: 'p1', optionIds: ['o1'] })
  })

  it('mueve y borra con su endpoint', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)

    await moveModel('m1', -1)
    await deleteModel('m1')

    expect(fetchMock.mock.calls[0][0]).toBe('/api/catalog/m1/move')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ direction: -1 })
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE')
  })
})
