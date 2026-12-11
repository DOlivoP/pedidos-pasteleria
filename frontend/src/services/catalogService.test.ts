import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CatalogModelInput } from '../types/catalog'
import { requestLoginCode, verifyCode } from './authService'
import { createModel, deleteModel, getCatalog, moveModel, readVisibleCatalog, updateModel } from './catalogService'
import { getBlob } from './mock/photoStore'
import { uploadPhoto } from './photosService'
import { writeSession } from './session'

const jpeg = () => new Blob([new Uint8Array(4)], { type: 'image/jpeg' })

async function input(overrides: Partial<CatalogModelInput> = {}): Promise<CatalogModelInput> {
  return {
    name: ' Pastel de flores ',
    description: 'Betún blanco con flores.',
    photoId: await uploadPhoto(jpeg()),
    items: [{ kind: 'cake', people: 20, shape: 'round', tiers: [{ flavor: 'Vainilla', filling: 'Fresa' }] }],
    decoration: 'medium',
    extras: [],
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

  it('el link solo ve los modelos visibles', async () => {
    await createModel(await input())
    await createModel(await input({ name: 'Oculto', visible: false }))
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
    writeSession({ token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', role: 'owner' } })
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
      items: [{ kind: 'cupcake', quantity: 12, flavor: 'Chocolate', filling: '' }],
      decoration: 'simple',
      extras: [],
      visible: true,
    }

    await expect(createModel({ ...model, name: '  ' })).rejects.toThrow('Escribe el nombre del modelo.')
    expect(fetchMock).not.toHaveBeenCalled()

    await createModel(model)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/catalog')
    expect(JSON.parse(init.body).name).toBe('Pastel de flores')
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
