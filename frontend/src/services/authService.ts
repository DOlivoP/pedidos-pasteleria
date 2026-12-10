import type { AuthSession, CodeChallenge, User } from '../types/user'
import { formatContact, parseContact, type Contact } from '../utils/contact'
import { ServiceError } from './errors'
import { newId, readJson, removeKey, simulateNetwork, writeJson } from './mock/network'
import { DEMO_ACCOUNTS, type Account } from './mock/users'

/*
  Inicio de sesión con código, simulado.
  La persona escribe su correo o teléfono, recibe un código de 6 dígitos y lo
  escribe en la app. No hay contraseñas.

  TODO backend:
    POST /api/auth/signup  { name, contact }  -> 202, manda el código (409 si la cuenta ya existe)
    POST /api/auth/code    { contact }        -> 202, manda el código (404 si no hay cuenta)
    POST /api/auth/verify  { contact, code }  -> 200 { token, user } con un JWT
  El servidor guarda solo el hash del código, lo manda por correo o SMS, lo
  vence a los 10 minutos y limita los intentos. Aquí todo eso vive en localStorage.
*/

const SESSION_KEY = 'session'
const ACCOUNTS_KEY = 'accounts.v1'
const CODES_KEY = 'codes.v1'

export const CODE_LENGTH = 6
const CODE_TTL_MS = 10 * 60 * 1000
const RESEND_AFTER_MS = 30 * 1000
const MAX_ATTEMPTS = 5

/** Un código mandado que todavía no se usa. */
type PendingCode = {
  code: string
  expiresAt: number
  attempts: number
  /** Si viene de "crear cuenta", el nombre de la cuenta que se va a crear. */
  signupName: string | null
}

/** Pide un código para entrar con una cuenta que ya existe. */
export async function requestLoginCode(contactText: string): Promise<CodeChallenge> {
  await simulateNetwork()
  const contact = requireContact(contactText)
  if (!findAccount(contact)) {
    const what = contact.kind === 'email' ? 'ese correo' : 'ese teléfono'
    throw new ServiceError('not-found', `No hay una cuenta con ${what}. Revisa cómo lo escribiste o crea una cuenta.`)
  }
  return sendCode(contact, null)
}

/** Pide un código para crear una cuenta nueva. La cuenta se crea al confirmar el código. */
export async function requestSignupCode(name: string, contactText: string): Promise<CodeChallenge> {
  await simulateNetwork()
  const cleanName = name.trim()
  if (!cleanName) throw new ServiceError('invalid', 'Escribe tu nombre.')
  const contact = requireContact(contactText)
  if (findAccount(contact)) {
    const what = contact.kind === 'email' ? 'ese correo' : 'ese teléfono'
    throw new ServiceError('conflict', `Ya hay una cuenta con ${what}. Entra con él.`)
  }
  return sendCode(contact, cleanName)
}

/** Revisa el código. Si es correcto, abre la sesión (y crea la cuenta si era nueva). */
export async function verifyCode(contactText: string, code: string): Promise<AuthSession> {
  await simulateNetwork()
  const contact = requireContact(contactText)
  const codes = readCodes()
  const key = contactKey(contact)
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

  let account = findAccount(contact)
  if (!account) {
    if (!pending.signupName) throw new ServiceError('not-found', 'Ya no existe esta cuenta.')
    account = {
      id: newId(),
      name: pending.signupName,
      email: contact.kind === 'email' ? contact.value : null,
      phone: contact.kind === 'phone' ? contact.value : null,
    }
    writeJson(ACCOUNTS_KEY, [...readAccounts(), account])
  }

  const session: AuthSession = { token: `demo-token-${newId()}`, user: { id: account.id, name: account.name } }
  writeJson(SESSION_KEY, session)
  return session
}

/** La sesión guardada en este navegador, si hay. */
export async function getCurrentSession(): Promise<AuthSession | null> {
  // TODO backend: revisar que el JWT no haya vencido o pedir GET /api/auth/me.
  await simulateNetwork()
  return readSession()
}

export async function logout(): Promise<void> {
  removeKey(SESSION_KEY)
}

/** Para los otros servicios: la persona que hace la petición. */
export function requireCurrentUser(): User {
  // TODO backend: el servidor sabe quién es por el JWT; si venció, responde 401.
  const session = readSession()
  if (!session) throw new ServiceError('unauthorized', 'Tu sesión terminó. Entra de nuevo.')
  return session.user
}

/* ---------- Ayudantes ---------- */

function requireContact(text: string): Contact {
  const contact = parseContact(text)
  if (!contact) throw new ServiceError('invalid', 'Escribe un correo o un teléfono de 10 dígitos.')
  return contact
}

function sendCode(contact: Contact, signupName: string | null): CodeChallenge {
  const now = Date.now()
  const codes = readCodes()
  const code = randomCode()
  codes[contactKey(contact)] = { code, expiresAt: now + CODE_TTL_MS, attempts: 0, signupName }
  writeJson(CODES_KEY, codes)
  return {
    sentTo: formatContact(contact),
    channel: contact.kind,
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

function contactKey(contact: Contact): string {
  return `${contact.kind}:${contact.value}`
}

function readAccounts(): Account[] {
  return readJson<Account[]>(ACCOUNTS_KEY) ?? DEMO_ACCOUNTS.map((a) => ({ ...a }))
}

function findAccount(contact: Contact): Account | undefined {
  return readAccounts().find((a) => (contact.kind === 'email' ? a.email === contact.value : a.phone === contact.value))
}

function readCodes(): Record<string, PendingCode> {
  return readJson<Record<string, PendingCode>>(CODES_KEY) ?? {}
}

function readSession(): AuthSession | null {
  return readJson<AuthSession>(SESSION_KEY) ?? null
}
