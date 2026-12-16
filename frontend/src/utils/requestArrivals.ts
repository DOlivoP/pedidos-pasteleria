import type { OrderRequest } from '../types/request'

/** Cada cuánto se vuelve a pedir la bandeja mientras la app está a la vista. */
export const REQUESTS_POLL_MS = 60_000

/**
 * El aviso para las solicitudes nuevas que no estaban en la carga anterior. Sin carga anterior
 * (la primera al abrir la app) no hay aviso: todas serían "nuevas" y solo haría ruido.
 */
export function arrivalMessage(previousIds: ReadonlySet<string> | undefined, list: OrderRequest[]): string | undefined {
  if (!previousIds) return undefined
  const arrived = list.filter((r) => r.status === 'new' && !previousIds.has(r.id))
  if (arrived.length === 0) return undefined
  if (arrived.length === 1) return `Llegó una solicitud de ${arrived[0].customer.name}`
  return `Llegaron ${arrived.length} solicitudes nuevas`
}
