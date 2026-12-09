export type User = {
  id: string
  name: string
  /** El correo con el que entra a Firebase. */
  email: string
}

/** Las personas que usan la app. */
export const USERS: User[] = [
  // Personas de ejemplo con correos inventados (example.com no existe).
  { id: 'ana', name: 'Ana', email: 'ana@example.com' },
  { id: 'luis', name: 'Luis', email: 'luis@example.com' },
]

/**
 * Contraseña del "modo muestra" (cuando la app no está conectada a Firebase).
 * Está dentro del código: solo sirve para la demostración.
 * Con Firebase, cada persona usa la contraseña de su propia cuenta.
 */
export const DEMO_PASSWORD = 'demo'

/** Cuántos días hacia atrás se cargan los pedidos (para no gastar lecturas de Firebase). */
export const DAYS_OF_HISTORY = 60

export function userName(id: string): string {
  return USERS.find((u) => u.id === id)?.name ?? id
}
