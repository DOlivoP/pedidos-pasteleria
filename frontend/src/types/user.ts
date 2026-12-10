/** Una persona del equipo de la pastelería. */
export type User = {
  id: string
  name: string
}

/** Lo que regresa el inicio de sesión. */
export type AuthSession = {
  /** Con el backend será un JWT que se manda en cada petición. */
  token: string
  user: User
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
   * El código, solo en modo muestra, para poder probar sin correo ni SMS.
   * TODO backend: el servidor nunca regresa el código; lo manda por correo o SMS.
   */
  demoCode?: string
}
