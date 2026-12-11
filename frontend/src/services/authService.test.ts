import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCurrentSession, logout, requestLoginCode, requestSignupCode, requireCurrentUser, verifyCode } from './authService'
import { ServiceError } from './errors'

beforeEach(() => {
  window.localStorage.clear()
})

/** Pide el código y lo confirma, como haría la persona. */
async function signIn(email: string) {
  const challenge = await requestLoginCode(email)
  return verifyCode(email, challenge.demoCode!)
}

describe('authService', () => {
  it('entra con el correo de una cuenta de ejemplo y recuerda la sesión', async () => {
    const challenge = await requestLoginCode('Ana@Ejemplo.com')
    expect(challenge.sentTo).toBe('ana@ejemplo.com')
    expect(challenge.demoCode).toMatch(/^\d{6}$/)

    const session = await verifyCode('ana@ejemplo.com', challenge.demoCode!)
    expect(session.user.name).toBe('Ana')
    expect(await getCurrentSession()).toEqual(session)
    expect(requireCurrentUser().id).toBe('ana')
  })

  it('entra con el correo escrito de otra forma', async () => {
    const session = await signIn('  Luis@Ejemplo.COM ')
    expect(session.user.name).toBe('Luis')
  })

  it('no manda código a un correo sin cuenta', async () => {
    await expect(requestLoginCode('nadie@ejemplo.com')).rejects.toMatchObject({ code: 'not-found' })
  })

  it('rechaza lo que no es correo, también un teléfono', async () => {
    await expect(requestLoginCode('ana')).rejects.toMatchObject({ code: 'invalid' })
    await expect(requestLoginCode('55 1234 5678')).rejects.toMatchObject({ code: 'invalid' })
  })

  it('rechaza un código equivocado sin abrir sesión', async () => {
    await requestLoginCode('ana@ejemplo.com')
    await expect(verifyCode('ana@ejemplo.com', '000000x')).rejects.toMatchObject({ code: 'invalid' })
    expect(await getCurrentSession()).toBeNull()
  })

  it('invalida el código después de 5 intentos fallidos', async () => {
    const { demoCode } = await requestLoginCode('ana@ejemplo.com')
    const wrong = demoCode === '111111' ? '222222' : '111111'
    for (let i = 0; i < 5; i++) await expect(verifyCode('ana@ejemplo.com', wrong)).rejects.toBeInstanceOf(ServiceError)
    await expect(verifyCode('ana@ejemplo.com', demoCode!)).rejects.toMatchObject({ message: expect.stringContaining('venció') })
  })

  it('un código solo sirve una vez', async () => {
    const { demoCode } = await requestLoginCode('ana@ejemplo.com')
    await verifyCode('ana@ejemplo.com', demoCode!)
    await expect(verifyCode('ana@ejemplo.com', demoCode!)).rejects.toMatchObject({ code: 'invalid' })
  })

  it('crea una cuenta nueva al confirmar el código', async () => {
    const { demoCode } = await requestSignupCode('Marta', 'Dulce Marta', 'marta@ejemplo.com')
    const session = await verifyCode('marta@ejemplo.com', demoCode!)
    expect(session.user.name).toBe('Marta')

    await logout()
    const again = await signIn('marta@ejemplo.com')
    expect(again.user.id).toBe(session.user.id)
  })

  it('no crea la cuenta si nunca se confirma el código', async () => {
    await requestSignupCode('Marta', 'Dulce Marta', 'marta@ejemplo.com')
    await expect(requestLoginCode('marta@ejemplo.com')).rejects.toMatchObject({ code: 'not-found' })
  })

  it('no deja crear una cuenta con un correo que ya existe', async () => {
    await expect(requestSignupCode('Otra Ana', 'Otra pastelería', 'ana@ejemplo.com')).rejects.toMatchObject({ code: 'conflict' })
  })

  it('cierra la sesión', async () => {
    await signIn('ana@ejemplo.com')
    await logout()
    expect(await getCurrentSession()).toBeNull()
    expect(() => requireCurrentUser()).toThrow(ServiceError)
  })

  it('pide el nombre de la pastelería al crear una cuenta', async () => {
    await expect(requestSignupCode('Marta', '  ', 'marta@ejemplo.com')).rejects.toMatchObject({
      code: 'invalid',
      message: 'Escribe el nombre de tu pastelería.',
    })
  })
})

describe('authService con la API', () => {
  function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }

  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '/api')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('manda el correo ya limpio y convierte las fechas', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(202, {
        sentTo: 'ana@ejemplo.com',
        expiresAt: '2026-12-10T18:10:00Z',
        resendAt: '2026-12-10T18:00:30Z',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const challenge = await requestLoginCode(' Ana@Ejemplo.com ')

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ email: 'ana@ejemplo.com' })
    expect(challenge.resendAt).toEqual(new Date('2026-12-10T18:00:30Z'))
    expect(challenge.demoCode).toBeUndefined()
  })

  it('guarda el token al entrar y lo manda en las peticiones siguientes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', role: 'owner' } }))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'u1', name: 'Ana López' }))
    vi.stubGlobal('fetch', fetchMock)

    await verifyCode('ana@ejemplo.com', '123456')
    const session = await getCurrentSession()

    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/me')
    expect(fetchMock.mock.calls[1][1].headers).toEqual({ Authorization: 'Bearer jwt-de-prueba' })
    // El nombre se actualiza con lo que dice el servidor.
    expect(session?.user.name).toBe('Ana López')
  })

  it('olvida la sesión si el servidor ya no acepta el token', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { token: 'jwt-vencido', user: { id: 'u1', name: 'Ana', role: 'owner' } }))
      .mockResolvedValueOnce(jsonResponse(401, { status: 401, detail: 'Tu sesión terminó. Entra de nuevo.' }))
    vi.stubGlobal('fetch', fetchMock)

    await verifyCode('ana@ejemplo.com', '123456')

    expect(await getCurrentSession()).toBeNull()
    expect(() => requireCurrentUser()).toThrow(ServiceError)
  })

  it('sin conexión conserva la sesión guardada', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { token: 'jwt', user: { id: 'u1', name: 'Ana', role: 'owner' } }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)

    await verifyCode('ana@ejemplo.com', '123456')

    expect((await getCurrentSession())?.token).toBe('jwt')
  })
})
