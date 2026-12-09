import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_PASSWORD, getCurrentSession, getLoginUsers, login, logout, requireCurrentUser } from './authService'
import { ServiceError } from './errors'

beforeEach(() => {
  window.localStorage.clear()
})

describe('authService', () => {
  it('lista las personas que pueden entrar', async () => {
    const users = await getLoginUsers()
    expect(users.map((u) => u.id)).toEqual(['ana', 'luis'])
  })

  it('entra con la contraseña correcta y recuerda la sesión', async () => {
    const session = await login('ana', DEMO_PASSWORD)
    expect(session.user.name).toBe('Ana')
    expect(session.token).toBeTruthy()
    expect(await getCurrentSession()).toEqual(session)
    expect(requireCurrentUser().id).toBe('ana')
  })

  it('rechaza una contraseña incorrecta', async () => {
    await expect(login('ana', 'otra')).rejects.toMatchObject({ code: 'unauthorized' })
    expect(await getCurrentSession()).toBeNull()
  })

  it('rechaza a una persona que no existe', async () => {
    await expect(login('nadie', DEMO_PASSWORD)).rejects.toBeInstanceOf(ServiceError)
  })

  it('cierra la sesión', async () => {
    await login('luis', DEMO_PASSWORD)
    await logout()
    expect(await getCurrentSession()).toBeNull()
    expect(() => requireCurrentUser()).toThrow(ServiceError)
  })
})
