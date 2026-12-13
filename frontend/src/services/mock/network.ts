/*
  Mientras no hay backend, los servicios guardan en localStorage y esperan
  un poco antes de responder, como lo haría una API. Así se ven y se diseñan
  los estados de carga. En las pruebas no se espera.
*/

const MIN_MS = 250
const MAX_MS = 600

export function simulateNetwork(): Promise<void> {
  if (import.meta.env.MODE === 'test') return Promise.resolve()
  const ms = MIN_MS + Math.random() * (MAX_MS - MIN_MS)
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const PREFIX = 'pedidos.'

/** Lee un valor guardado como JSON. Si no existe o no se puede leer, regresa undefined. */
export function readJson<T>(key: string): T | undefined {
  try {
    const raw = window.localStorage.getItem(PREFIX + key)
    return raw === null ? undefined : (JSON.parse(raw) as T)
  } catch {
    return undefined
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Sin espacio o almacenamiento bloqueado: los datos viven solo mientras la pestaña esté abierta.
  }
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(PREFIX + key)
  } catch {
    // Nada que hacer.
  }
}

/** Borra todo lo que el modo muestra guardó en este navegador. */
export function removeAll(): void {
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => window.localStorage.removeItem(key))
  } catch {
    // Nada que hacer.
  }
}

export function newId(): string {
  // crypto.randomUUID solo existe en páginas seguras (https o localhost).
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto && window.isSecureContext) return crypto.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}
