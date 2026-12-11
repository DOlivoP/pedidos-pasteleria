import type { Role, User } from '../../types/user'

/** Una cuenta guardada: la persona, el correo con el que entra y su rol. */
export type Account = User & {
  email: string
  role: Role
  /** Cuándo la quitaron del equipo (ISO). Como en la API, la cuenta se queda para sus pedidos. */
  removedAt?: string | null
}

/** Cuentas inventadas que ya existen en el modo muestra. Ana es la dueña; Luis, del equipo. */
export const DEMO_ACCOUNTS: Account[] = [
  { id: 'ana', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner' },
  { id: 'luis', name: 'Luis', email: 'luis@ejemplo.com', role: 'staff' },
]

/** Las mismas personas, sin su correo, para firmar los pedidos de ejemplo. */
export const DEMO_USERS: User[] = DEMO_ACCOUNTS.map(({ id, name }) => ({ id, name }))
