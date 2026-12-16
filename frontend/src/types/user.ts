/** Una persona del equipo, como aparece en un pedido o un pago. */
export type User = {
  id: string
  name: string
}

/** owner: la dueña, que además cambia precios, marca y equipo. staff: el resto del equipo. */
export type Role = 'owner' | 'staff'

/**
 * Quien abrió la sesión, con su rol (la app lo usa para esconder lo que no puede hacer), su
 * correo (ahí se manda el código para crear o cambiar la contraseña) y si ya tiene contraseña.
 */
export type SessionUser = User & { role: Role; email: string; hasPassword: boolean }

/** Lo que regresa el inicio de sesión. */
export type AuthSession = {
  /** Con la API es un JWT que se manda en cada petición. En modo muestra es un texto cualquiera. */
  token: string
  user: SessionUser
}

/** Lo que regresa el servidor después de mandar un código para entrar. */
export type CodeChallenge = {
  /** El correo al que se mandó, ya limpio: "ana@ejemplo.com". */
  sentTo: string
  /** Hasta cuándo sirve el código. */
  expiresAt: Date
  /** Desde cuándo se puede pedir otro. */
  resendAt: Date
  /**
   * El código mismo, para probar sin mandar correos. Llega en modo muestra y
   * cuando la API corre con el perfil dev; en cualquier otro caso no viene.
   */
  demoCode?: string
}
