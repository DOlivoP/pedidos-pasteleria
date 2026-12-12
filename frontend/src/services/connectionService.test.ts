import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { requestLoginCode, verifyCode } from './authService'
import { createConnectionKey, getConnectionKey, mcpServerUrl, revokeConnectionKey } from './connectionService'

async function signIn(email: string) {
  const { demoCode } = await requestLoginCode(email)
  return verifyCode(email, demoCode!)
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('connectionService en modo muestra', () => {
  it('la llave completa solo se ve al crearla', async () => {
    await signIn('ana@ejemplo.com')
    expect(await getConnectionKey()).toBeNull()

    const created = await createConnectionKey()
    expect(created.key).toMatch(/^pa_[A-Za-z0-9_-]{43}$/)
    expect(created.keyPrefix).toBe(created.key!.slice(0, 10))

    expect(await getConnectionKey()).toEqual({ ...created, key: null })
  })

  it('crear otra reemplaza la anterior, y borrarla la quita', async () => {
    await signIn('ana@ejemplo.com')
    const first = await createConnectionKey()
    const second = await createConnectionKey()
    expect(second.key).not.toBe(first.key)
    expect((await getConnectionKey())?.keyPrefix).toBe(second.keyPrefix)

    await revokeConnectionKey()
    expect(await getConnectionKey()).toBeNull()
  })

  it('solo la dueña maneja la llave', async () => {
    await signIn('luis@ejemplo.com')
    await expect(createConnectionKey()).rejects.toMatchObject({ code: 'forbidden' })
  })
})

describe('mcpServerUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('cambia /api por /mcp y completa una dirección relativa', () => {
    vi.stubEnv('VITE_API_URL', 'https://api.ejemplo.com/api')
    expect(mcpServerUrl()).toBe('https://api.ejemplo.com/mcp')
    vi.stubEnv('VITE_API_URL', '/api')
    expect(mcpServerUrl()).toBe(`${window.location.origin}/mcp`)
  })

  it('en modo muestra no hay servidor', () => {
    vi.stubEnv('VITE_API_URL', '')
    expect(mcpServerUrl()).toBeNull()
  })
})
