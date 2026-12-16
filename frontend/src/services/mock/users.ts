import type { Role, User } from '../../types/user'

/** Una cuenta guardada: la persona, el correo con el que entra y su rol. */
export type Account = User & {
  email: string
  role: Role
  /** Cuándo la quitaron del equipo (ISO). Como en la API, la cuenta se queda para sus pedidos. */
  removedAt?: string | null
  /** El hash de su contraseña, o null si entra solo con código. Ver hashPassword en authService. */
  passwordHash?: string | null
}

/** La contraseña de prueba de Ana y Luis, la misma que DevDataSeeder.DEMO_PASSWORD en el backend. */
export const DEMO_PASSWORD = 'pastel-de-prueba'
/** SHA-256 de DEMO_PASSWORD, para no guardar la contraseña tal cual ni en el modo muestra. */
const DEMO_PASSWORD_HASH = '116cb325acd47661a7aba7c5eb722ee058f5c87541229c3487df6f8146f988b9'

/** Cuentas inventadas que ya existen en el modo muestra. Ana es la dueña; Luis, del equipo. */
export const DEMO_ACCOUNTS: Account[] = [
  { id: 'ana', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', passwordHash: DEMO_PASSWORD_HASH },
  { id: 'luis', name: 'Luis', email: 'luis@ejemplo.com', role: 'staff', passwordHash: DEMO_PASSWORD_HASH },
]

/** Las mismas personas, sin su correo, para firmar los pedidos de ejemplo. */
export const DEMO_USERS: User[] = DEMO_ACCOUNTS.map(({ id, name }) => ({ id, name }))
