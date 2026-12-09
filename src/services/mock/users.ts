import type { User } from '../../types/user'

/** Una cuenta guardada: la persona y con qué entra. */
export type Account = User & {
  email: string | null
  /** 10 dígitos, sin espacios. */
  phone: string | null
}

/** Cuentas inventadas que ya existen en el modo muestra. */
export const DEMO_ACCOUNTS: Account[] = [
  { id: 'ana', name: 'Ana', email: 'ana@ejemplo.com', phone: null },
  { id: 'luis', name: 'Luis', email: null, phone: '5512345678' },
]

/** Las mismas personas, sin sus datos de contacto, para firmar los pedidos de ejemplo. */
export const DEMO_USERS: User[] = DEMO_ACCOUNTS.map(({ id, name }) => ({ id, name }))
