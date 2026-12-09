import type { AuthSession, User } from '../types/user'
import { ServiceError } from './errors'
import { readJson, removeKey, simulateNetwork, writeJson } from './mock/network'
import { DEMO_PASSWORD, DEMO_USERS } from './mock/users'

/*
  Inicio de sesión simulado.
  TODO backend: POST /api/auth/login con usuario y contraseña; el servidor
  revisa la contraseña con BCrypt y regresa un JWT. Por ahora solo se compara con
  la contraseña del modo muestra y se guarda un token falso.
*/

const SESSION_KEY = 'session'

export { DEMO_PASSWORD }

/** Las personas que aparecen para elegir en la pantalla de entrada. */
export async function getLoginUsers(): Promise<User[]> {
  // TODO backend: con login por usuario y contraseña esta lista desaparece.
  await simulateNetwork()
  return DEMO_USERS.map((u) => ({ ...u }))
}

export async function login(userId: string, password: string): Promise<AuthSession> {
  await simulateNetwork()
  const user = DEMO_USERS.find((u) => u.id === userId)
  if (!user) throw new ServiceError('not-found', 'No encontramos a esa persona.')
  if (password.trim() !== DEMO_PASSWORD) throw new ServiceError('unauthorized', 'Esa contraseña no es. Revisa e intenta otra vez.')
  const session: AuthSession = { token: `demo-token-${user.id}`, user: { ...user } }
  writeJson(SESSION_KEY, session)
  return session
}

/** La sesión guardada en este navegador, si hay. */
export async function getCurrentSession(): Promise<AuthSession | null> {
  // TODO backend: validar el JWT (que no haya vencido) o pedir GET /api/auth/me.
  await simulateNetwork()
  return readSession()
}

export async function logout(): Promise<void> {
  removeKey(SESSION_KEY)
}

/** Para los otros servicios: la persona que hace la petición. */
export function requireCurrentUser(): User {
  // TODO backend: el servidor sabe quién es por el JWT; la app no manda este dato.
  const session = readSession()
  if (!session) throw new ServiceError('unauthorized', 'Tu sesión terminó. Vuelve a entrar.')
  return session.user
}

function readSession(): AuthSession | null {
  return readJson<AuthSession>(SESSION_KEY) ?? null
}
