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
