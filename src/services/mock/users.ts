import type { User } from '../../types/user'

/** Personas inventadas para el modo muestra. */
export const DEMO_USERS: User[] = [
  { id: 'ana', name: 'Ana' },
  { id: 'luis', name: 'Luis' },
]

/** Contraseña del modo muestra. Está en el código porque no protege nada real. */
export const DEMO_PASSWORD = 'demo'
