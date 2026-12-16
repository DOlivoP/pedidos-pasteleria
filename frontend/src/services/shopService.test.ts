import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { brand } from '../config/brand'
import { requestLoginCode, requestSignupCode, verifyCode } from './authService'
import { writeJson } from './mock/network'
import { getBlob } from './mock/photoStore'
import { uploadPhoto } from './photosService'
import { getPublicShop } from './requestsService'
import { cacheBrand, completeSetup, deleteMyShop, getMyShop, readCachedBrand, updateBrand, updateDeliveryFee, type BrandInput } from './shopService'

const png = () => new Blob([new Uint8Array(4)], { type: 'image/png' })

const input = (overrides: Partial<BrandInput> = {}): BrandInput => ({
  name: ' Dulce Lupe ',
  slug: 'dulce-lupe',
  palette: 'mora',
  logoPhotoId: null,
  ...overrides,
})

beforeEach(async () => {
  window.localStorage.clear()
  const { demoCode } = await requestLoginCode('ana@ejemplo.com')
  await verifyCode('ana@ejemplo.com', demoCode!)
})

describe('shopService', () => {
  it('arranca con la marca de brand.ts', async () => {
    expect(await getMyShop()).toMatchObject({ name: brand.name, slug: brand.slug, palette: brand.palette, logoPhotoId: null })
  })

  it('guarda la marca y el link público usa el slug nuevo', async () => {
    const saved = await updateBrand(input())
    expect(saved).toMatchObject({ name: 'Dulce Lupe', slug: 'dulce-lupe', palette: 'mora' })
    expect(await getMyShop()).toEqual(saved)

    await expect(getPublicShop(brand.slug)).rejects.toMatchObject({ code: 'not-found' })
    expect(await getPublicShop('dulce-lupe')).toMatchObject({ name: 'Dulce Lupe', palette: 'mora' })
  })

  it('rechaza una paleta que no existe y un link con formato inválido', async () => {
    await expect(updateBrand(input({ palette: 'limon' as never }))).rejects.toMatchObject({ code: 'invalid', message: expect.stringContaining('paletas') })
    await expect(updateBrand(input({ slug: 'Dulce Lupe' }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(updateBrand(input({ name: ' ' }))).rejects.toMatchObject({ message: 'Escribe el nombre de la pastelería.' })
  })

  it('al cambiar el logo borra el anterior', async () => {
    const first = await uploadPhoto(png())
    await updateBrand(input({ logoPhotoId: first }))
    const second = await uploadPhoto(png())
    await updateBrand(input({ logoPhotoId: second }))
    await vi.waitFor(async () => expect(await getBlob(first)).toBeUndefined())
    expect(await getBlob(second)).toBeDefined()
  })

  it('una cuenta nueva ve la configuración inicial hasta que la termina', async () => {
    expect((await getMyShop()).setupCompleted).toBe(true)

    const { demoCode } = await requestSignupCode('Marta', 'Dulce Marta', 'marta@ejemplo.com')
    await verifyCode('marta@ejemplo.com', demoCode!)
    expect((await getMyShop()).setupCompleted).toBe(false)

    // Guardar la marca no la da por terminada; eso solo lo hace completeSetup.
    await updateBrand(input())
    expect((await getMyShop()).setupCompleted).toBe(false)
    expect((await completeSetup()).setupCompleted).toBe(true)
    expect(await getMyShop()).toMatchObject({ name: 'Dulce Lupe', setupCompleted: true })
  })

  it('cambia el envío, que también ve el link, sin tocar la marca', async () => {
    expect((await getMyShop()).deliveryFee).toBe(80)
    expect((await updateDeliveryFee(0)).deliveryFee).toBe(0)
    await updateBrand(input())
    expect(await getMyShop()).toMatchObject({ name: 'Dulce Lupe', deliveryFee: 0 })
    expect((await getPublicShop('dulce-lupe')).deliveryFee).toBe(0)
  })

  it('rechaza un envío negativo o con centavos, y solo la dueña lo cambia', async () => {
    await expect(updateDeliveryFee(-1)).rejects.toMatchObject({ message: 'El costo de envío no puede ser negativo.' })
    await expect(updateDeliveryFee(12.5)).rejects.toMatchObject({ message: 'El costo de envío debe ser en pesos enteros.' })
    const { demoCode } = await requestLoginCode('luis@ejemplo.com')
    await verifyCode('luis@ejemplo.com', demoCode!)
    await expect(updateDeliveryFee(50)).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('solo la dueña termina la configuración inicial', async () => {
    const { demoCode } = await requestLoginCode('luis@ejemplo.com')
    await verifyCode('luis@ejemplo.com', demoCode!)
    await expect(completeSetup()).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('pasa a una paleta el color que este navegador guardaba antes', async () => {
    writeJson('shop.v1', { name: 'Dulce Lupe', primaryColor: '#1d4ed8' })
    writeJson('brand.v1', { name: 'Dulce Lupe', primaryColor: '#c2410c', logoPhotoId: null })

    const shop = await getMyShop()
    expect(shop.palette).toBe('mora')
    expect(shop).not.toHaveProperty('primaryColor')
    expect(readCachedBrand()).toEqual({ name: 'Dulce Lupe', palette: 'caramelo', logoPhotoId: null })
  })

  it('recuerda la última marca en el dispositivo', () => {
    expect(readCachedBrand()).toEqual({ name: brand.name, palette: brand.palette, logoPhotoId: null })
    cacheBrand({ name: 'Dulce Lupe', palette: 'mora', logoPhotoId: 'logo-1' })
    expect(readCachedBrand()).toEqual({ name: 'Dulce Lupe', palette: 'mora', logoPhotoId: 'logo-1' })
  })

  it('al borrar la pastelería se va todo lo guardado y la sesión termina', async () => {
    const logo = await uploadPhoto(png())
    await updateBrand(input({ logoPhotoId: logo }))
    cacheBrand({ name: 'Dulce Lupe', palette: 'mora', logoPhotoId: logo })

    await deleteMyShop()

    await expect(getMyShop()).rejects.toMatchObject({ code: 'unauthorized' })
    expect(await getBlob(logo)).toBeUndefined()
    expect(readCachedBrand()).toEqual({ name: brand.name, palette: brand.palette, logoPhotoId: null })
    // La muestra vuelve a empezar: se puede entrar otra vez con sus datos de ejemplo.
    const { demoCode } = await requestLoginCode('ana@ejemplo.com')
    await verifyCode('ana@ejemplo.com', demoCode!)
    expect(await getMyShop()).toMatchObject({ name: brand.name })
  })

  it('solo un admin borra la pastelería', async () => {
    const { demoCode } = await requestLoginCode('luis@ejemplo.com')
    await verifyCode('luis@ejemplo.com', demoCode!)
    await expect(deleteMyShop()).rejects.toMatchObject({ code: 'forbidden' })
    expect(await getMyShop()).toMatchObject({ name: brand.name })
  })
})

describe('shopService con la API', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '/api')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('manda la marca con PUT y regresa el 409 del link repetido', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 's1', ...input(), palette: 'mora' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Otra pastelería ya usa ese link. Prueba con otro.' }), { status: 409 }))
    vi.stubGlobal('fetch', fetchMock)

    expect(await updateBrand(input())).toMatchObject({ id: 's1', palette: 'mora' })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/shop/brand')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body)).toEqual(input())

    await expect(updateBrand(input({ slug: 'otra' }))).rejects.toMatchObject({ code: 'conflict', message: 'Otra pastelería ya usa ese link. Prueba con otro.' })
  })

  it('termina la configuración inicial con POST', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ id: 's1', ...input(), setupCompleted: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)

    expect(await completeSetup()).toMatchObject({ setupCompleted: true })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/shop/setup-complete')
    expect(init.method).toBe('POST')
  })

  it('borra la pastelería con DELETE', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)

    await deleteMyShop()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/shop')
    expect(init.method).toBe('DELETE')
  })
})
