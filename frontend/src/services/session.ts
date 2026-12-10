import type { AuthSession } from '../types/user'
import { readJson, removeKey, writeJson } from './mock/network'

/*
  La sesión guardada en este navegador. Vive aparte de authService para que el
  cliente HTTP pueda leer el token sin importar authService, que a su vez usa el
  cliente HTTP.
*/

const SESSION_KEY = 'session'

export function readSession(): AuthSession | null {
  return readJson<AuthSession>(SESSION_KEY) ?? null
}

export function writeSession(session: AuthSession): void {
  writeJson(SESSION_KEY, session)
}

export function clearSession(): void {
  removeKey(SESSION_KEY)
}
