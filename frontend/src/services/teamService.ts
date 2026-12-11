import type { Role } from '../types/user'
import { formatContact, parseContact } from '../utils/contact'
import { readAccounts, requireCurrentUser, requireOwner, writeAccounts } from './authService'
import { ServiceError } from './errors'
import { apiRequest, isApiEnabled } from './http'
import { newId, simulateNetwork } from './mock/network'
import type { Account } from './mock/users'

/** Una persona del equipo. */
export type TeamMember = {
  id: string
  name: string
  /** Su correo o teléfono, listo para mostrarse. Solo llega a la dueña; para el resto es null. */
  contact: string | null
  role: Role
  /** Si es quien está usando la app. */
  you: boolean
}

export type NewMember = { name: string; contact: string; role: Role }

/*
  Con la API:
    GET    /api/team             -> el equipo, en el orden en que llegaron
    POST   /api/team             -> agrega a alguien (solo la dueña). 409 si su contacto ya tiene cuenta
    PUT    /api/team/{id}/role   -> cambia su rol (solo la dueña). 409 si la pastelería se quedaría sin dueña
    DELETE /api/team/{id}        -> lo quita (solo la dueña). Sus pedidos y pagos conservan su nombre
  En modo muestra, las mismas reglas sobre las cuentas guardadas en localStorage.
*/

export const LAST_OWNER = 'La pastelería necesita al menos una dueña. Antes nombra dueña a otra persona.'

export async function getTeam(): Promise<TeamMember[]> {
  if (isApiEnabled()) return apiRequest<TeamMember[]>('GET', '/team')
  await simulateNetwork()
  const me = requireCurrentUser()
  const isOwner = readAccounts().find((a) => a.id === me.id)?.role === 'owner'
  return active().map((a) => toMember(a, me.id, isOwner))
}

export async function addMember(input: NewMember): Promise<TeamMember> {
  const name = input.name.trim()
  if (!name) throw new ServiceError('invalid', 'Escribe su nombre.')
  const contact = parseContact(input.contact)
  if (!contact) throw new ServiceError('invalid', 'Escribe un correo o un teléfono de 10 dígitos.')
  if (isApiEnabled()) return apiRequest<TeamMember>('POST', '/team', { name, contact: contact.value, role: input.role })

  await simulateNetwork()
  const me = requireOwner()
  const accounts = readAccounts()
  const existing = accounts.find((a) => (contact.kind === 'email' ? a.email === contact.value : a.phone === contact.value))
  if (existing && !existing.removedAt) throw new ServiceError('conflict', 'Esa persona ya está en tu equipo.')
  let member: Account
  if (existing) {
    // Como en la API: si ya estuvo en el equipo, regresa con su misma cuenta.
    member = { ...existing, name, role: input.role, removedAt: null }
  } else {
    member = {
      id: newId(),
      name,
      email: contact.kind === 'email' ? contact.value : null,
      phone: contact.kind === 'phone' ? contact.value : null,
      role: input.role,
    }
  }
  writeAccounts([...accounts.filter((a) => a.id !== member.id), member])
  return toMember(member, me.id, true)
}

export async function changeRole(id: string, role: Role): Promise<TeamMember> {
  if (isApiEnabled()) return apiRequest<TeamMember>('PUT', `/team/${encodeURIComponent(id)}/role`, { role })
  await simulateNetwork()
  const me = requireOwner()
  const accounts = readAccounts()
  const member = accounts.find((a) => a.id === id && !a.removedAt)
  if (!member) throw new ServiceError('not-found', 'No encontramos a esa persona en tu equipo.')
  if (member.role === 'owner' && role !== 'owner') requireAnotherOwner()
  const updated = { ...member, role }
  writeAccounts(accounts.map((a) => (a.id === id ? updated : a)))
  return toMember(updated, me.id, true)
}

export async function removeMember(id: string): Promise<void> {
  if (isApiEnabled()) return apiRequest<void>('DELETE', `/team/${encodeURIComponent(id)}`)
  await simulateNetwork()
  const me = requireOwner()
  if (id === me.id) throw new ServiceError('conflict', 'No puedes quitarte del equipo. Pídele a otra dueña que lo haga.')
  const accounts = readAccounts()
  const member = accounts.find((a) => a.id === id && !a.removedAt)
  if (!member) throw new ServiceError('not-found', 'No encontramos a esa persona en tu equipo.')
  if (member.role === 'owner') requireAnotherOwner()
  writeAccounts(accounts.map((a) => (a.id === id ? { ...a, removedAt: new Date().toISOString() } : a)))
}

function active(): Account[] {
  return readAccounts().filter((a) => !a.removedAt)
}

function requireAnotherOwner(): void {
  if (active().filter((a) => a.role === 'owner').length <= 1) throw new ServiceError('conflict', LAST_OWNER)
}

function toMember(account: Account, myId: string, showContact: boolean): TeamMember {
  const raw = account.email ?? account.phone
  const parsed = raw ? parseContact(raw) : undefined
  return {
    id: account.id,
    name: account.name,
    contact: showContact && parsed ? formatContact(parsed) : null,
    role: account.role,
    you: account.id === myId,
  }
}
