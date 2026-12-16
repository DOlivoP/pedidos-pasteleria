import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { brand } from '../config/brand'
import { getBlob } from './mock/photoStore'
import { requestLoginCode, verifyCode } from './authService'
import { copyPhoto, deletePhoto, getPhotoUrl, MAX_PHOTO_BYTES, uploadPhoto, uploadPublicPhoto } from './photosService'
import { writeSession } from './session'

const jpeg = (size = 10) => new Blob([new Uint8Array(size)], { type: 'image/jpeg' })

beforeEach(async () => {
  window.localStorage.clear()
  const { demoCode } = await requestLoginCode('ana@ejemplo.com')
  await verifyCode('ana@ejemplo.com', demoCode!)
})

describe('photosService', () => {
  it('guarda una foto y la regresa por su id', async () => {
    const id = await uploadPhoto(jpeg(20))
    expect((await getBlob(id))?.size).toBe(20)
  })

  it('rechaza lo que no es imagen o pesa demasiado', async () => {
    await expect(uploadPhoto(new Blob(['hola'], { type: 'text/plain' }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(uploadPhoto(jpeg(MAX_PHOTO_BYTES + 1))).rejects.toMatchObject({ code: 'invalid' })
  })

  it('el cliente sube su foto sin sesión, solo con un link válido', async () => {
    expect(await uploadPublicPhoto(brand.slug, jpeg())).toBeTruthy()
    await expect(uploadPublicPhoto('otra', jpeg())).rejects.toMatchObject({ code: 'not-found' })
  })

  it('una copia sigue existiendo aunque se borre la original', async () => {
    const id = await uploadPhoto(jpeg(5))
    const copy = await copyPhoto(id)
    await deletePhoto(id)
    expect(await getBlob(id)).toBeUndefined()
    expect((await getBlob(copy))?.size).toBe(5)
  })
})

describe('photosService con la API', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '/api')
    writeSession({ token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } })
    // jsdom no trae URL.createObjectURL; aquí basta con saber qué Blob recibió.
    URL.createObjectURL = vi.fn(() => 'blob:prueba')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  function created(id: string): Response {
    return new Response(JSON.stringify({ id }), { status: 201, headers: { 'Content-Type': 'application/json' } })
  }

  it('sube la foto como multipart con el token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(created('f1'))
    vi.stubGlobal('fetch', fetchMock)

    await expect(uploadPhoto(jpeg(20))).resolves.toBe('f1')

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/photos')
    expect(init.headers.Authorization).toBe('Bearer jwt-de-prueba')
    expect((init.body as FormData).get('file')).toBeInstanceOf(Blob)
  })

  it('la foto del cliente y las fotos del link van sin token', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(created('f2')).mockResolvedValueOnce(new Response(new Blob(['x'])))
    vi.stubGlobal('fetch', fetchMock)

    await uploadPublicPhoto('dona-lupe', jpeg())
    await getPhotoUrl('f2', { isPublic: true })

    expect(fetchMock.mock.calls[0][0]).toBe('/api/public/shops/dona-lupe/photos')
    expect(fetchMock.mock.calls[0][1].headers).toBeUndefined()
    expect(fetchMock.mock.calls[1][0]).toBe('/api/photos/f2')
    expect(fetchMock.mock.calls[1][1].headers).toBeUndefined()
  })

  it('las fotos de la pastelería se piden con el token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Blob(['x'])))
    vi.stubGlobal('fetch', fetchMock)

    await expect(getPhotoUrl('f3')).resolves.toBe('blob:prueba')
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer jwt-de-prueba')
  })

  it('revisa el archivo antes de subirlo', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(uploadPhoto(jpeg(MAX_PHOTO_BYTES + 1))).rejects.toMatchObject({ code: 'invalid' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
