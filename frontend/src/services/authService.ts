import type { AuthSession, CodeChallenge, SessionUser, User } from '../types/user'
import { parseEmail } from '../utils/email'
import { ServiceError } from './errors'
import { apiRequest, isApiEnabled } from './http'
import { newId, readJson, simulateNetwork, writeJson } from './mock/network'
import { DEMO_ACCOUNTS, type Account } from './mock/users'
import { clearSession, readSession, writeSession } from './session'
import { resetSetupForNewAccount } from './shopService'

/*
  Inicio de sesión con código, sin contraseñas. La persona escribe su correo,
  recibe un código de 6 dígitos y lo escribe en la app. Por ahora no hay teléfono:
  mandar el código por SMS cuesta, y el proyecto es de gasto cero.

  Con la API (VITE_API_URL):
    POST /api/auth/signup  { name, shopName, email } -> 202, manda el código (409 si la cuenta ya existe)
    POST /api/auth/code    { email }                 -> 202, manda el código (404 si no hay cuenta)
    POST /api/auth/verify  { email, code }           -> 200 { token, user } con un JWT
    GET  /api/auth/me                                  -> 200 { id, name, role }, o 401 si el token ya no sirve
  El servidor guarda solo el hash del código, lo vence a los 10 minutos y
  limita los intentos.

  Sin API, lo mismo se simula en localStorage.
*/

const ACCOUNTS_KEY = 'accounts.v1'
const CODES_KEY = 'codes.v1'

export const CODE_LENGTH = 6
const CODE_TTL_MS = 10 * 60 * 1000
const RESEND_AFTER_MS = 30 * 1000
const MAX_ATTEMPTS = 5

/** Un código mandado que todavía no se usa (solo en modo muestra). */
type PendingCode = {
  code: string
  expiresAt: number
  attempts: number
  /** Si viene de "crear cuenta", el nombre de la cuenta que se va a crear. */
  signupName: string | null
}

/** Lo que regresa la API al mandar un código: las fechas llegan como texto ISO. */
type CodeChallengeDto = Omit<CodeChallenge, 'expiresAt' | 'resendAt'> & { expiresAt: string; resendAt: string }

/** Pide un código para entrar con una cuenta que ya existe. */
export async function requestLoginCode(emailText: string): Promise<CodeChallenge> {
  const email = requireEmail(emailText)
  if (isApiEnabled()) {
    return toChallenge(await apiRequest<CodeChallengeDto>('POST', '/auth/code', { email }))
  }

  await simulateNetwork()
  if (!findAccount(email) || findAccount(email)?.removedAt) {
    throw new ServiceError('not-found', `No hay una cuenta con ese correo. Revisa cómo lo escribiste o crea una cuenta.`)
  }
  return sendCode(email, null)
}

/**
 * Pide un código para crear una cuenta nueva con su pastelería. La cuenta se crea
 * al confirmar el código.
 */
export async function requestSignupCode(name: string, shopName: string, emailText: string): Promise<CodeChallenge> {
  const cleanName = name.trim()
  if (!cleanName) throw new ServiceError('invalid', 'Escribe tu nombre.')
  const cleanShopName = shopName.trim()
  if (!cleanShopName) throw new ServiceError('invalid', 'Escribe el nombre de tu pastelería.')
  const email = requireEmail(emailText)
  if (isApiEnabled()) {
    const body = { name: cleanName, shopName: cleanShopName, email }
    return toChallenge(await apiRequest<CodeChallengeDto>('POST', '/auth/signup', body))
  }

  await simulateNetwork()
  if (findAccount(email)) {
    throw new ServiceError('conflict', 'Ya hay una cuenta con ese correo. Entra con él.')
  }
  // En modo muestra no hay pastelerías: solo se revisa que el nombre venga.
  return sendCode(email, cleanName)
}

/** Revisa el código. Si es correcto, abre la sesión (y crea la cuenta si era nueva). */
export async function verifyCode(emailText: string, code: string): Promise<AuthSession> {
  const email = requireEmail(emailText)
  if (isApiEnabled()) {
    const session = await apiRequest<AuthSession>('POST', '/auth/verify', { email, code })
    writeSession(session)
    return session
  }

  await simulateNetwork()
  const codes = readCodes()
  const key = email
  const pending = codes[key]

  if (!pending || pending.expiresAt < Date.now()) {
    delete codes[key]
    writeJson(CODES_KEY, codes)
    throw new ServiceError('invalid', 'El código ya venció. Pide uno nuevo.')
  }
  if (code.replace(/\D/g, '') !== pending.code) {
    pending.attempts += 1
    if (pending.attempts >= MAX_ATTEMPTS) {
      delete codes[key]
      writeJson(CODES_KEY, codes)
      throw new ServiceError('invalid', 'Fallaron demasiados intentos. Pide un código nuevo.')
    }
    writeJson(CODES_KEY, codes)
    throw new ServiceError('invalid', 'Ese código no es. Revisa los 6 números.')
  }

  delete codes[key]
  writeJson(CODES_KEY, codes)

  let account = findAccount(email)
  if (!account) {
    if (!pending.signupName) throw new ServiceError('not-found', 'Ya no existe esta cuenta.')
    account = {
      id: newId(),
      name: pending.signupName,
      email,
      // Quien crea la cuenta es la dueña. En modo muestra todas las cuentas comparten la misma pastelería.
      role: 'owner',
    }
    writeAccounts([...readAccounts(), account])
    resetSetupForNewAccount()
  }
  if (account.removedAt) throw new ServiceError('not-found', REMOVED_MESSAGE)

  const session: AuthSession = { token: `demo-token-${newId()}`, user: toSessionUser(account) }
  writeSession(session)
  return session
}

/**
 * La sesión guardada en este navegador, si hay. Con la API se confirma que el
 * token siga sirviendo.
 */
export async function getCurrentSession(): Promise<AuthSession | null> {
  const session = readSession()
  if (!isApiEnabled()) {
    await simulateNetwork()
    if (!session) return null
    // Como la API: el rol se lee de la cuenta guardada, y si ya no está en el equipo, la sesión termina.
    const account = readAccounts().find((a) => a.id === session.user.id)
    if (!account || account.removedAt) {
      clearSession()
      return null
    }
    const fresh = { ...session, user: toSessionUser(account) }
    writeSession(fresh)
    return fresh
  }
  if (!session) return null
  try {
    const user = await apiRequest<SessionUser>('GET', '/auth/me')
    const fresh = { ...session, user }
    writeSession(fresh)
    return fresh
  } catch (error) {
    if (error instanceof ServiceError && error.code === 'unauthorized') {
      clearSession()
      return null
    }
    // Sin conexión no se sabe si el token sirve. Se deja entrar y cada pantalla
    // muestra su propio error si la API sigue sin responder.
    return session
  }
}

export async function logout(): Promise<void> {
  // El JWT no se puede "apagar" en el servidor: basta con olvidarlo aquí. Vence solo.
  clearSession()
}

/** Para los otros servicios: la persona que hace la petición. */
export function requireCurrentUser(): SessionUser {
  // Con la API esto solo evita peticiones sin sesión. Quien decide es el
  // servidor, que revisa el JWT y responde 401 si ya no sirve.
  const session = readSession()
  if (!session) throw new ServiceError('unauthorized', 'Tu sesión terminó. Entra de nuevo.')
  return session.user
}

/** Quien firma un pedido, un pago o una revisión: solo su id y nombre, como lo regresa la API. */
export function currentAuthor(): User {
  const { id, name } = requireCurrentUser()
  return { id, name }
}

export const FORBIDDEN_MESSAGE = 'Solo un admin de la pastelería puede hacer esto.'
const REMOVED_MESSAGE = 'Ya no formas parte del equipo de esta pastelería. Pídele a un admin que te agregue otra vez.'
export const INVALID_EMAIL = 'Escribe un correo válido, como ana@ejemplo.com.'

/**
 * Para el modo muestra: lo que en la API hace @PreAuthorize. El rol se lee de la cuenta
 * guardada, no de la sesión, para que un cambio de rol cuente de inmediato.
 */
export function requireOwner(): SessionUser {
  const user = requireCurrentUser()
  const account = readAccounts().find((a) => a.id === user.id)
  if (account?.role !== 'owner' || account.removedAt) throw new ServiceError('forbidden', FORBIDDEN_MESSAGE)
  return user
}

/* ---------- Ayudantes ---------- */

function requireEmail(text: string): string {
  const email = parseEmail(text)
  if (!email) throw new ServiceError('invalid', INVALID_EMAIL)
  return email
}

function toChallenge(dto: CodeChallengeDto): CodeChallenge {
  return { ...dto, expiresAt: new Date(dto.expiresAt), resendAt: new Date(dto.resendAt) }
}

function sendCode(email: string, signupName: string | null): CodeChallenge {
  const now = Date.now()
  const codes = readCodes()
  const code = randomCode()
  codes[email] = { code, expiresAt: now + CODE_TTL_MS, attempts: 0, signupName }
  writeJson(CODES_KEY, codes)
  return {
    sentTo: email,
    expiresAt: new Date(now + CODE_TTL_MS),
    resendAt: new Date(now + RESEND_AFTER_MS),
    demoCode: code,
  }
}

/** 6 dígitos al azar con el generador seguro del navegador. */
function randomCode(): string {
  const [n] = crypto.getRandomValues(new Uint32Array(1))
  return String(n % 10 ** CODE_LENGTH).padStart(CODE_LENGTH, '0')
}

/**
 * Las cuentas del modo muestra. Las que se guardaron en una versión anterior pueden no traer rol
 * o correo (antes se entraba también con teléfono): toman los de la cuenta de ejemplo, y las que
 * siguen sin correo se dejan fuera.
 */
export function readAccounts(): Account[] {
  const stored = readJson<Partial<Account>[]>(ACCOUNTS_KEY) ?? DEMO_ACCOUNTS.map((a) => ({ ...a }))
  return stored.flatMap((a) => {
    const demo = DEMO_ACCOUNTS.find((d) => d.id === a.id)
    const email = a.email ?? demo?.email
    if (!a.id || !a.name || !email) return []
    return [{ id: a.id, name: a.name, email, role: a.role ?? demo?.role ?? 'owner', removedAt: a.removedAt ?? null }]
  })
}

export function writeAccounts(accounts: Account[]): void {
  writeJson(ACCOUNTS_KEY, accounts)
}

function toSessionUser(account: Account): SessionUser {
  return { id: account.id, name: account.name, role: account.role }
}

function findAccount(email: string): Account | undefined {
  return readAccounts().find((a) => a.email === email)
}

function readCodes(): Record<string, PendingCode> {
  return readJson<Record<string, PendingCode>>(CODES_KEY) ?? {}
}
