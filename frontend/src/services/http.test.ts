import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiRequest, isApiEnabled } from './http'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('http', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('usa la API solo si VITE_API_URL existe', () => {
    vi.stubEnv('VITE_API_URL', '')
    expect(isApiEnabled()).toBe(false)
    vi.stubEnv('VITE_API_URL', '/api')
    expect(isApiEnabled()).toBe(true)
  })

  it('manda el cuerpo como JSON y regresa la respuesta', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiRequest('POST', '/orders/1/payments', { amount: 100 })).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledWith('/api/orders/1/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"amount":100}',
    })
  })

  it.each([
    [400, 'invalid'],
    [401, 'unauthorized'],
    [404, 'not-found'],
    [409, 'conflict'],
    [413, 'invalid'],
    [500, 'unknown'],
  ])('convierte un %i en el error %s con el mensaje de la API', async (status, code) => {
    vi.stubEnv('VITE_API_URL', '/api')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(status, { status, detail: 'Mensaje de la API.' })))

    await expect(apiRequest('GET', '/orders/1')).rejects.toMatchObject({ code, message: 'Mensaje de la API.' })
  })

  it('usa un mensaje propio si la respuesta de error no es JSON', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 })))

    await expect(apiRequest('GET', '/orders')).rejects.toMatchObject({ code: 'unknown', message: 'Algo salió mal. Vuelve a intentarlo.' })
  })

  it('una respuesta que no es JSON, como la página de carga del hosting, da un mensaje claro', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Despertando</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })))

    await expect(apiRequest('GET', '/orders')).rejects.toMatchObject({ code: 'unknown', message: expect.stringContaining('despertando') })
  })

  it('avisa cuando no hay conexión', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(apiRequest('GET', '/orders')).rejects.toMatchObject({ code: 'unknown', message: expect.stringContaining('No hay conexión') })
  })

  it('manda los archivos como FormData, sin Content-Type JSON', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, { id: 'f1' }))
    vi.stubGlobal('fetch', fetchMock)
    const form = new FormData()
    form.append('file', new Blob(['x'], { type: 'image/jpeg' }))

    await expect(apiRequest('POST', '/photos', form)).resolves.toEqual({ id: 'f1' })
    const [, init] = fetchMock.mock.calls[0]
    // El navegador pone el Content-Type multipart con su separador; si lo pusiéramos a mano, faltaría.
    expect(init.headers).toBeUndefined()
    expect(init.body).toBe(form)
  })

  it('una respuesta 204 no tiene cuerpo', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))

    await expect(apiRequest('DELETE', '/catalog/1')).resolves.toBeUndefined()
  })
})
