import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCurrentSession } from './authService'
import { deleteModel, getCatalog } from './catalogService'
import { mcpServerUrl } from './connectionService'
import { isDemo } from './demo'
import { isApiEnabled } from './http'
import { prepareDemo } from './mock/demoData'
import { writeJson } from './mock/network'
import { getPhotoUrl } from './photosService'
import { getPublicShop } from './requestsService'
import { readSession } from './session'
import { deleteMyShop } from './shopService'
import { getStats } from './statsService'

const open = (url: string) => window.history.replaceState(null, '', url)

beforeEach(() => {
  window.localStorage.clear()
  // jsdom no trae createObjectURL.
  URL.createObjectURL = vi.fn(() => 'blob:foto')
  // Como en producción: con una API configurada.
  vi.stubEnv('VITE_API_URL', 'https://api.ejemplo.com/api')
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('La demo no debe usar la red'))))
  open('/?demo')
})

afterEach(() => {
  open('/')
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('demo pública', () => {
  it('se activa con la dirección y sigue activa al cambiar de pantalla', () => {
    open('/?demo#/ajustes')
    expect(isDemo()).toBe(true)
    expect(isApiEnabled()).toBe(false)
    expect(mcpServerUrl()).toBeNull()
    open('/#/ajustes')
    expect(isDemo()).toBe(false)
    expect(isApiEnabled()).toBe(true)
  })

  it('entra como la admin y muestra datos sin pedir nada a la API', async () => {
    await prepareDemo()
    const session = await getCurrentSession()
    expect(session?.user).toMatchObject({ name: 'Ana', role: 'owner' })
    const stats = await getStats('month', new Date())
    expect(stats.sales.count).toBeGreaterThan(0)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('trae un catálogo con imágenes, que también sale en el link para clientes', async () => {
    await prepareDemo()
    const catalog = await getCatalog()
    expect(catalog).toHaveLength(4)
    for (const model of catalog) await expect(getPhotoUrl(model.photoId)).resolves.toMatch(/^blob:/)
    expect((await getPublicShop('mi-pasteleria')).catalog).toHaveLength(4)
  })

  it('respeta lo que alguien ya cambió en su demo', async () => {
    await prepareDemo()
    for (const model of await getCatalog()) await deleteModel(model.id)
    await prepareDemo()
    expect(await getCatalog()).toHaveLength(0)
  })

  it('no toca la sesión real, ni al borrar la pastelería de la demo', async () => {
    open('/')
    writeJson('session', { token: 'jwt-real', user: { id: '1', name: 'Real' } })
    open('/?demo')
    await prepareDemo()
    expect(readSession()?.user.name).toBe('Ana')
    await deleteMyShop()
    expect(readSession()).toBeNull()
    open('/')
    expect(readSession()?.token).toBe('jwt-real')
  })
})
