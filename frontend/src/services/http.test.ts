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

  it('avisa cuando no hay conexión', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(apiRequest('GET', '/orders')).rejects.toMatchObject({ code: 'unknown', message: expect.stringContaining('No hay conexión') })
  })
})
