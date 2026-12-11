/*
  Sabe si alguna petición a la API lleva mucho esperando. En el plan gratis de Render, la API se
  duerme tras 15 minutos sin visitas y tarda alrededor de un minuto en despertar. Mientras tanto,
  la app muestra un aviso para que la espera no parezca un error (ver ServerWakingNotice).
*/

/** Después de cuánto tiempo una petición cuenta como lenta. Despierta, la API responde en menos. */
export const SLOW_AFTER_MS = 4000

let slowCount = 0
const listeners = new Set<() => void>()

function setSlowCount(next: number) {
  slowCount = next
  listeners.forEach((listener) => listener())
}

/** Si hay al menos una petición esperando más de SLOW_AFTER_MS. */
export function isWaitingForServer(): boolean {
  return slowCount > 0
}

/** Avisa cada vez que cambia isWaitingForServer. Regresa la función para dejar de escuchar. */
export function subscribeToServerWait(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Sigue una petición: si tarda más de SLOW_AFTER_MS, cuenta como lenta hasta que termine. */
export async function trackServerWait<T>(request: Promise<T>): Promise<T> {
  let slow = false
  const timer = setTimeout(() => {
    slow = true
    setSlowCount(slowCount + 1)
  }, SLOW_AFTER_MS)
  try {
    return await request
  } finally {
    clearTimeout(timer)
    if (slow) setSlowCount(slowCount - 1)
  }
}
