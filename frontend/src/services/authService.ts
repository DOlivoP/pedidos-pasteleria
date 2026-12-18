import type { AuthSession, CodeChallenge, SessionUser, User } from '../types/user'
import { parseEmail } from '../utils/email'
import { ServiceError } from './errors'
import { apiRequest, isApiEnabled } from './http'
import { newId, readJson, removeKey, simulateNetwork, writeJson } from './mock/network'
import { DEMO_ACCOUNTS, type Account } from './mock/users'
import { clearSession, readSession, writeSession } from './session'
import { resetSetupForNewAccount } from './shopService'

/*
  Dos formas de entrar. Con código: la persona escribe su correo, recibe un código de
  6 dígitos y lo escribe en la app. Con contraseña, si ya creó una. La contraseña se crea,
  se cambia y se recupera con un código, así que crear la cuenta siempre es con código.
  No hay teléfono: mandar el código por SMS cuesta, y el proyecto es de gasto cero.

  Con la API (VITE_API_URL):
    POST /api/auth/signup   { name, shopName, email }  -> 202, manda el código (409 si la cuenta ya existe)
    POST /api/auth/code     { email }                  -> 202, manda el código (404 si no hay cuenta)
    POST /api/auth/verify   { email, code }            -> 200 { token, user } con un JWT
    POST /api/auth/login    { email, password }        -> 200 { token, user }, o 401 con un solo mensaje
    POST /api/auth/password { email, code, password }  -> 200 { token, user }, y guarda la contraseña
    GET  /api/auth/me                                   -> 200 { id, name, email, role, hasPassword }, o 401
  El servidor guarda solo hashes (del código y de la contraseña, con BCrypt), vence
  los códigos a los 10 minutos y limita los intentos.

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
  const pending = consumeCode(email, code)
  return openSession(findOrCreate(email, pending))
}

export const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_BYTES = 72
const WRONG_PASSWORD = 'Correo o contraseña incorrectos.'

/**
 * Entra con correo y contraseña. Como la API, el error es el mismo si el correo no existe,
 * si no tiene contraseña o si no coincide.
 */
export async function loginWithPassword(emailText: string, password: string): Promise<AuthSession> {
  const email = requireEmail(emailText)
  if (!password) throw new ServiceError('invalid', 'Escribe tu contraseña.')
  if (isApiEnabled()) {
    const session = await apiRequest<AuthSession>('POST', '/auth/login', { email, password })
    writeSession(session)
    return session
  }

  await simulateNetwork()
  const account = findAccount(email)
  const hash = await hashPassword(password)
  if (!account?.passwordHash || account.passwordHash !== hash) throw new ServiceError('unauthorized', WRONG_PASSWORD)
  return openSession(account)
}

/**
 * Crea o cambia la contraseña con un código de requestLoginCode, y abre la sesión. Sirve
 * también para "Olvidé mi contraseña". Si la contraseña no cumple las reglas, el código no
 * se gasta y se puede probar con otra.
 */
export async function setPassword(emailText: string, code: string, password: string): Promise<AuthSession> {
  const email = requireEmail(emailText)
  const ruleError = passwordError(password)
  if (ruleError) throw new ServiceError('invalid', ruleError)
  if (isApiEnabled()) {
    const session = await apiRequest<AuthSession>('POST', '/auth/password', { email, code, password })
    writeSession(session)
    return session
  }

  await simulateNetwork()
  const pending = consumeCode(email, code)
  const account = findOrCreate(email, pending)
  if (account.removedAt) throw new ServiceError('not-found', REMOVED_MESSAGE)
  const updated = { ...account, passwordHash: await hashPassword(password) }
  writeAccounts(readAccounts().map((a) => (a.id === updated.id ? updated : a)))
  return openSession(updated)
}

/**
 * Las reglas de la API: de 8 caracteres a 72 bytes. BCrypt solo usa los primeros 72 bytes, y
 * en UTF-8 una "ñ" ocupa 2. Regresa el mensaje del problema, o undefined si la contraseña sirve.
 */
export function passwordError(password: string): string | undefined {
  if ([...password].length < MIN_PASSWORD_LENGTH) return 'Usa al menos 8 caracteres.'
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) return 'Esa contraseña es demasiado larga. Usa una más corta.'
  return undefined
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

/** Revisa el código del modo muestra y lo borra: sirve una sola vez. */
function consumeCode(email: string, code: string): PendingCode {
  const codes = readCodes()
  const pending = codes[email]

  if (!pending || pending.expiresAt < Date.now()) {
    delete codes[email]
    writeJson(CODES_KEY, codes)
    throw new ServiceError('invalid', 'El código ya venció. Pide uno nuevo.')
  }
  if (code.replace(/\D/g, '') !== pending.code) {
    pending.attempts += 1
    if (pending.attempts >= MAX_ATTEMPTS) {
      delete codes[email]
      writeJson(CODES_KEY, codes)
      throw new ServiceError('invalid', 'Fallaron demasiados intentos. Pide un código nuevo.')
    }
    writeJson(CODES_KEY, codes)
    throw new ServiceError('invalid', 'Ese código no es. Revisa los 6 números.')
  }

  delete codes[email]
  writeJson(CODES_KEY, codes)
  return pending
}

/** La cuenta del correo, o una nueva si el código era para crearla. */
function findOrCreate(email: string, pending: PendingCode): Account {
  const found = findAccount(email)
  if (found) return found
  if (!pending.signupName) throw new ServiceError('not-found', 'Ya no existe esta cuenta.')
  const account: Account = {
    id: newId(),
    name: pending.signupName,
    email,
    // Quien crea la cuenta es la dueña. En modo muestra todas las cuentas comparten la misma pastelería.
    role: 'owner',
  }
  writeAccounts([...readAccounts(), account])
  resetSetupForNewAccount()
  return account
}

function openSession(account: Account): AuthSession {
  if (account.removedAt) throw new ServiceError('not-found', REMOVED_MESSAGE)
  const session: AuthSession = { token: `demo-token-${newId()}`, user: toSessionUser(account) }
  writeSession(session)
  return session
}

/** La demo pública entra directo como Ana, la admin, para que se vea la app completa. */
export function openDemoSession(): AuthSession {
  return openSession(DEMO_ACCOUNTS[0])
}

/**
 * Solo para el modo muestra: el navegador no trae BCrypt, así que se guarda el SHA-256 para no
 * dejar la contraseña tal cual en localStorage. SHA-256 es demasiado rápido para una base de
 * verdad; la API usa BCrypt (ver docs/aprendizaje/contrasenas-bcrypt.md).
 */
async function hashPassword(password: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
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
    // Las cuentas guardadas antes de la Fase 36 no traen contraseña: las de ejemplo toman la de prueba.
    const passwordHash = a.passwordHash === undefined ? (demo?.passwordHash ?? null) : a.passwordHash
    return [{ id: a.id, name: a.name, email, role: a.role ?? demo?.role ?? 'owner', removedAt: a.removedAt ?? null, passwordHash }]
  })
}

export function writeAccounts(accounts: Account[]): void {
  writeJson(ACCOUNTS_KEY, accounts)
}

function toSessionUser(account: Account): SessionUser {
  return { id: account.id, name: account.name, email: account.email, role: account.role, hasPassword: Boolean(account.passwordHash) }
}

function findAccount(email: string): Account | undefined {
  return readAccounts().find((a) => a.email === email)
}

function readCodes(): Record<string, PendingCode> {
  return readJson<Record<string, PendingCode>>(CODES_KEY) ?? {}
}

/* ---------- Cómo prefiere entrar la persona en este celular ---------- */

export type LoginMethod = 'password' | 'code'
const METHOD_KEY = 'loginMethod.v1'

/**
 * Con qué entró la última vez en este navegador. Sin dato, con contraseña: las cuentas nuevas se
 * crean con una. Quien no tiene, toca "Entrar con un código" y desde ahí se recuerda.
 */
export function lastLoginMethod(): LoginMethod {
  return readJson<LoginMethod>(METHOD_KEY) === 'code' ? 'code' : 'password'
}

export function rememberLoginMethod(method: LoginMethod): void {
  writeJson(METHOD_KEY, method)
}

/* ---------- La última cuenta que entró en este navegador ---------- */

/**
 * Lo que la entrada muestra en "Continuar como": el correo y el nombre, nunca la contraseña ni
 * el token. El nombre de la pastelería no se guarda aquí; sale de la marca guardada, que es la
 * de esta misma cuenta.
 */
export type RememberedAccount = Pick<SessionUser, 'email' | 'name'>
const ACCOUNT_KEY = 'lastAccount.v1'

export function rememberedAccount(): RememberedAccount | undefined {
  const saved = readJson<Partial<RememberedAccount>>(ACCOUNT_KEY)
  if (!saved?.email || !saved.name) return undefined
  return { email: saved.email, name: saved.name }
}

export function rememberAccount({ email, name }: RememberedAccount): void {
  writeJson(ACCOUNT_KEY, { email, name })
}

/** "Usar otra cuenta", o la pastelería se borró: la entrada vuelve a pedir el correo. */
export function forgetAccount(): void {
  removeKey(ACCOUNT_KEY)
}
