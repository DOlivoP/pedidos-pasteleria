/*
  Una persona entra con su correo o con su teléfono, escritos en el mismo campo.
  Aquí se decide cuál de los dos es y se deja en una forma única para compararlo:
  el correo en minúsculas y el teléfono como 10 dígitos.
*/

export type Contact = { kind: 'email'; value: string } | { kind: 'phone'; value: string }

// Suficiente para atrapar errores de dedo. El servidor confirma que existe al mandar el código.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Regresa el contacto normalizado, o null si no parece correo ni teléfono. */
export function parseContact(text: string): Contact | null {
  const trimmed = text.trim()
  if (trimmed.includes('@')) {
    const email = trimmed.toLowerCase()
    return EMAIL.test(email) ? { kind: 'email', value: email } : null
  }
  if (/[^\d\s()+-]/.test(trimmed)) return null
  let digits = trimmed.replace(/\D/g, '')
  // Acepta el número con la clave de México al inicio (+52 o 52).
  if (digits.length === 12 && digits.startsWith('52')) digits = digits.slice(2)
  return digits.length === 10 ? { kind: 'phone', value: digits } : null
}

/** Cómo se muestra el contacto: el teléfono en grupos de 2, 4 y 4. */
export function formatContact(contact: Contact): string {
  if (contact.kind === 'email') return contact.value
  const d = contact.value
  return `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`
}
