/** Una persona del equipo, como aparece en un pedido o un pago. */
export type User = {
  id: string
  name: string
}

/** owner: la dueña, que además cambia precios, marca y equipo. staff: el resto del equipo. */
export type Role = 'owner' | 'staff'

/** Quien abrió la sesión, con su rol. La app lo usa para esconder lo que no puede hacer. */
export type SessionUser = User & { role: Role }

/** Lo que regresa el inicio de sesión. */
export type AuthSession = {
  /** Con la API es un JWT que se manda en cada petición. En modo muestra es un texto cualquiera. */
  token: string
  user: SessionUser
}

/** Lo que regresa el servidor después de mandar un código para entrar. */
export type CodeChallenge = {
  /** A dónde se mandó, listo para mostrarse: "ana@ejemplo.com" o "55 1234 5678". */
  sentTo: string
  channel: 'email' | 'phone'
  /** Hasta cuándo sirve el código. */
  expiresAt: Date
  /** Desde cuándo se puede pedir otro. */
  resendAt: Date
  /**
   * El código mismo, para probar sin correo ni SMS. Llega en modo muestra y
   * cuando la API corre con el perfil dev; en cualquier otro caso no viene.
   */
  demoCode?: string
}
