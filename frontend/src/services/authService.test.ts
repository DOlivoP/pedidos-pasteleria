import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  forgetAccount,
  getCurrentSession,
  lastLoginMethod,
  loginWithPassword,
  logout,
  passwordError,
  rememberAccount,
  rememberedAccount,
  rememberLoginMethod,
  requestLoginCode,
  requestSignupCode,
  requireCurrentUser,
  setPassword,
  verifyCode,
} from './authService'
import { ServiceError } from './errors'
import { DEMO_PASSWORD } from './mock/users'

beforeEach(() => {
  window.localStorage.clear()
})

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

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

describe('authService con contraseña', () => {
  it('las cuentas de ejemplo entran con la contraseña de prueba', async () => {
    const session = await loginWithPassword(' Ana@Ejemplo.com ', DEMO_PASSWORD)
    expect(session.user).toMatchObject({ name: 'Ana', email: 'ana@ejemplo.com', hasPassword: true })
    expect(requireCurrentUser().id).toBe('ana')
  })

  it('da el mismo error si el correo no existe, si no tiene contraseña o si no coincide', async () => {
    const challenge = await requestSignupCode('Marta', 'Dulce Marta', 'marta@ejemplo.com')
    await verifyCode('marta@ejemplo.com', challenge.demoCode!)
    await logout()

    const wrong = { code: 'unauthorized', message: 'Correo o contraseña incorrectos.' }
    await expect(loginWithPassword('nadie@ejemplo.com', DEMO_PASSWORD)).rejects.toMatchObject(wrong)
    await expect(loginWithPassword('marta@ejemplo.com', DEMO_PASSWORD)).rejects.toMatchObject(wrong)
    await expect(loginWithPassword('ana@ejemplo.com', 'otra-contrasena')).rejects.toMatchObject(wrong)
    expect(() => requireCurrentUser()).toThrow(ServiceError)
  })

  it('crea la contraseña con un código y después entra con ella', async () => {
    const signup = await requestSignupCode('Marta', 'Dulce Marta', 'marta@ejemplo.com')
    const first = await verifyCode('marta@ejemplo.com', signup.demoCode!)
    expect(first.user.hasPassword).toBe(false)

    const challenge = await requestLoginCode('marta@ejemplo.com')
    const session = await setPassword('marta@ejemplo.com', challenge.demoCode!, 'mi-contraseña')
    expect(session.user.hasPassword).toBe(true)
    // No se guarda la contraseña tal cual, ni en el modo muestra.
    const stored = window.localStorage.getItem('pedidos.accounts.v1')
    expect(stored).toContain('passwordHash')
    expect(stored).not.toContain('mi-contraseña')

    await logout()
    expect((await loginWithPassword('marta@ejemplo.com', 'mi-contraseña')).user.name).toBe('Marta')
  })

  it('crea la cuenta nueva con su contraseña usando el código del registro', async () => {
    const signup = await requestSignupCode('Marta', 'Dulce Marta', 'marta@ejemplo.com')
    await expect(setPassword('marta@ejemplo.com', signup.demoCode!, 'corta')).rejects.toMatchObject({ code: 'invalid' })

    const session = await setPassword('marta@ejemplo.com', signup.demoCode!, 'mi-contraseña')
    expect(session.user).toMatchObject({ name: 'Marta', role: 'owner', hasPassword: true })

    await logout()
    expect((await loginWithPassword('marta@ejemplo.com', 'mi-contraseña')).user.name).toBe('Marta')
  })

  it('si la contraseña no cumple, el código no se gasta', async () => {
    const challenge = await requestLoginCode('luis@ejemplo.com')
    await expect(setPassword('luis@ejemplo.com', challenge.demoCode!, 'corta')).rejects.toMatchObject({ code: 'invalid' })

    await setPassword('luis@ejemplo.com', challenge.demoCode!, 'una-mas-larga')
    await logout()
    await expect(loginWithPassword('luis@ejemplo.com', DEMO_PASSWORD)).rejects.toMatchObject({ code: 'unauthorized' })
    expect((await loginWithPassword('luis@ejemplo.com', 'una-mas-larga')).user.name).toBe('Luis')
  })

  it('sin el código correcto no cambia la contraseña', async () => {
    await requestLoginCode('ana@ejemplo.com')
    await expect(setPassword('ana@ejemplo.com', '000000', 'contraseña-nueva')).rejects.toMatchObject({ code: 'invalid' })
    expect((await loginWithPassword('ana@ejemplo.com', DEMO_PASSWORD)).user.name).toBe('Ana')
  })

  it('cuenta caracteres para el mínimo y bytes para el máximo, como la API', () => {
    expect(passwordError('1234567')).toBe('Usa al menos 8 caracteres.')
    // 8 emojis son 8 caracteres aunque JavaScript cuente 16 unidades.
    expect(passwordError('🎂'.repeat(7))).toBeDefined()
    expect(passwordError('🎂'.repeat(8))).toBeUndefined()
    expect(passwordError('ñ'.repeat(36))).toBeUndefined()
    // 37 "ñ" son 74 bytes en UTF-8: BCrypt ignoraría los últimos.
    expect(passwordError('ñ'.repeat(37))).toBeDefined()
  })

  it('recuerda en este navegador con qué entró la persona', () => {
    expect(lastLoginMethod()).toBe('password')
    rememberLoginMethod('code')
    expect(lastLoginMethod()).toBe('code')
    rememberLoginMethod('password')
    expect(lastLoginMethod()).toBe('password')
  })

  it('recuerda la última cuenta sin su contraseña, y la olvida', () => {
    expect(rememberedAccount()).toBeUndefined()
    rememberAccount({ email: 'ana@ejemplo.com', name: 'Ana' })
    expect(rememberedAccount()).toEqual({ email: 'ana@ejemplo.com', name: 'Ana' })
    expect(window.localStorage.getItem('pedidos.lastAccount.v1')).not.toContain(DEMO_PASSWORD)
    forgetAccount()
    expect(rememberedAccount()).toBeUndefined()
  })

  it('ignora una cuenta recordada a la que le falta el correo o el nombre', () => {
    window.localStorage.setItem('pedidos.lastAccount.v1', JSON.stringify({ email: 'ana@ejemplo.com' }))
    expect(rememberedAccount()).toBeUndefined()
  })
})

describe('authService con la API', () => {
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
      .mockResolvedValueOnce(jsonResponse(200, { token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } }))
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
      .mockResolvedValueOnce(jsonResponse(200, { token: 'jwt-vencido', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } }))
      .mockResolvedValueOnce(jsonResponse(401, { status: 401, detail: 'Tu sesión terminó. Entra de nuevo.' }))
    vi.stubGlobal('fetch', fetchMock)

    await verifyCode('ana@ejemplo.com', '123456')

    expect(await getCurrentSession()).toBeNull()
    expect(() => requireCurrentUser()).toThrow(ServiceError)
  })

  it('sin conexión conserva la sesión guardada', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { token: 'jwt', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)

    await verifyCode('ana@ejemplo.com', '123456')

    expect((await getCurrentSession())?.token).toBe('jwt')
  })
})

describe('authService con contraseña y la API', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '/api')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  const session = { token: 'jwt', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: true } }

  it('entra con POST /auth/login y guarda la sesión', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(200, session))
    vi.stubGlobal('fetch', fetchMock)

    await loginWithPassword(' Ana@Ejemplo.com', 'secreta-123')

    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/login')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ email: 'ana@ejemplo.com', password: 'secreta-123' })
    expect(requireCurrentUser().hasPassword).toBe(true)
  })

  it('manda código y contraseña a POST /auth/password', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(200, session))
    vi.stubGlobal('fetch', fetchMock)

    await setPassword('ana@ejemplo.com', '123456', 'secreta-123')

    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/password')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ email: 'ana@ejemplo.com', code: '123456', password: 'secreta-123' })
  })

  it('no llama a la API si la contraseña es muy corta', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(setPassword('ana@ejemplo.com', '123456', 'corta')).rejects.toMatchObject({ code: 'invalid' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
