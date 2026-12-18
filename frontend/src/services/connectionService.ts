import { requireOwner } from './authService'
import { apiRequest, isApiEnabled } from './http'
import { readJson, simulateNetwork, writeJson } from './mock/network'

/**
 * La llave con la que un asistente de IA, como Claude, entra al servidor MCP de la pastelería.
 * La llave completa solo llega al crearla; después solo se ve su principio.
 */
export type ConnectionKey = {
  /** La llave completa. Solo viene al crearla; después siempre es null. */
  key: string | null
  keyPrefix: string
  createdAt: string
  lastUsedAt: string | null
}

/*
  Con la API (solo la dueña):
    GET    /api/connection-key  -> la llave sin la llave en sí, o 204 si no hay
    POST   /api/connection-key  -> crea una y la regresa completa. Reemplaza la anterior
    DELETE /api/connection-key  -> la borra: el asistente conectado deja de tener acceso
  En modo muestra la llave es de ejemplo y no conecta nada, porque no hay servidor MCP.
*/

const STORAGE_KEY = 'connectionKeys.v1'

/**
 * La dirección completa del servidor MCP: la de la API, cambiando /api por /mcp. En desarrollo la
 * API es relativa ("/api"), así que se completa con el dominio de la app. Null en modo muestra.
 */
export function mcpServerUrl(): string | null {
  const api = isApiEnabled() ? import.meta.env.VITE_API_URL : undefined
  return api ? new URL(`${api.replace(/\/api\/?$/, '')}/mcp`, window.location.origin).href : null
}

export async function getConnectionKey(): Promise<ConnectionKey | null> {
  if (isApiEnabled()) return (await apiRequest<ConnectionKey | undefined>('GET', '/connection-key')) ?? null
  await simulateNetwork()
  const me = requireOwner()
  const saved = readAll()[me.id]
  return saved ? { ...saved, key: null } : null
}

export async function createConnectionKey(): Promise<ConnectionKey> {
  if (isApiEnabled()) return apiRequest<ConnectionKey>('POST', '/connection-key')
  await simulateNetwork()
  const me = requireOwner()
  const key = `pa_${randomPart()}`
  const created: ConnectionKey = { key, keyPrefix: key.slice(0, 10), createdAt: new Date().toISOString(), lastUsedAt: null }
  // Como en la API: se guarda todo menos la llave.
  writeJson(STORAGE_KEY, { ...readAll(), [me.id]: { ...created, key: null } })
  return created
}

export async function revokeConnectionKey(): Promise<void> {
  if (isApiEnabled()) return apiRequest<void>('DELETE', '/connection-key')
  await simulateNetwork()
  const me = requireOwner()
  const all = readAll()
  delete all[me.id]
  writeJson(STORAGE_KEY, all)
}

function readAll(): Record<string, ConnectionKey> {
  return readJson<Record<string, ConnectionKey>>(STORAGE_KEY) ?? {}
}

/** 32 bytes al azar en base64url, como la llave de la API. */
function randomPart(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
