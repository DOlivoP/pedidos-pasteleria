/*
  Las reglas del link para clientes. Son las mismas que revisa la API (Slugs.java); aquí sirven
  para avisar antes de guardar y para el modo muestra.
*/

/** Igual que Slugs.MAX_LENGTH en la API. */
export const MAX_SLUG_LENGTH = 50

/** Minúsculas sin acentos, números y guiones sueltos entre palabras. */
export function isValidSlug(slug: string): boolean {
  return slug.length <= MAX_SLUG_LENGTH && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
}
