/*
  Ligas para contactar al cliente desde su teléfono guardado.
  Los teléfonos se guardan como los escribió la persona ("55 1234 5678"),
  así que aquí se dejan solo los dígitos.
*/

/** Clave de México para WhatsApp cuando el número tiene 10 dígitos. */
const COUNTRY_CODE = '52'

export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '')
}

/** Un teléfono de 10 dígitos como "55 1234 5678". Cualquier otro se deja como lo escribieron. */
export function formatPhone(phone: string): string {
  const d = phoneDigits(phone)
  return d.length === 10 ? `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}` : phone.trim()
}

/** Liga para llamar. Sin dígitos, regresa undefined. */
export function callUrl(phone: string): string | undefined {
  const digits = phoneDigits(phone)
  return digits ? `tel:${digits}` : undefined
}

/**
 * Liga para abrir el chat de WhatsApp con el cliente.
 * Un número de 10 dígitos se toma como de México; uno más largo ya trae su clave.
 */
export function whatsappUrl(phone: string, text?: string): string | undefined {
  const digits = phoneDigits(phone)
  if (digits.length < 10) return undefined
  const full = digits.length === 10 ? COUNTRY_CODE + digits : digits
  return `https://wa.me/${full}` + (text ? `?text=${encodeURIComponent(text)}` : '')
}
