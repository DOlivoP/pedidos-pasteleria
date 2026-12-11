/*
  Se entra a la app con el correo. Aquí se deja en una forma única para compararlo:
  sin espacios y en minúsculas. Las mismas reglas que la API (EmailAddress.java).
*/

// Suficiente para atrapar errores de dedo. El servidor confirma que existe al mandar el código.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** El largo máximo que permite el estándar de correo. */
const MAX_LENGTH = 254

/** Regresa el correo limpio, o null si no parece un correo. */
export function parseEmail(text: string): string | null {
  const email = text.trim().toLowerCase()
  return EMAIL.test(email) && email.length <= MAX_LENGTH ? email : null
}
