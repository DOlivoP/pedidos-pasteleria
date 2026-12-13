import { brand } from '../config/brand'
import { isValidSlug, normalizeColor, readableWithWhite } from '../utils/brandRules'
import { requireCurrentUser, requireOwner } from './authService'
import { ServiceError } from './errors'
import { apiRequest, isApiEnabled } from './http'
import { readJson, removeAll, simulateNetwork, writeJson } from './mock/network'
import { clearBlobs } from './mock/photoStore'
import { deletePhoto } from './photosService'

/** La pastelería de quien entró, con su marca. El slug arma su link para clientes. */
export type Shop = {
  id: string
  name: string
  slug: string
  /** "#rrggbb". Con texto blanco encima pasa el contraste AA. */
  primaryColor: string
  /** La foto del logo. Sin logo, la app dibuja la inicial del nombre. */
  logoPhotoId: string | null
  /** Si la dueña ya terminó o saltó la configuración inicial. Mientras sea false, la app se la muestra al entrar. */
  setupCompleted: boolean
}

export type BrandInput = Omit<Shop, 'id' | 'setupCompleted'>

/*
  Con la API:
    GET /api/shop         -> la pastelería y su marca
    PUT /api/shop/brand   -> cambia nombre, link, color y logo. Solo la dueña (403); 409 si otra pastelería ya usa el link
    POST /api/shop/setup-complete -> marca la configuración inicial como terminada. Solo la dueña (403)
    DELETE /api/shop      -> borra la pastelería con todos sus datos. Solo un admin (403)
  En modo muestra solo hay una pastelería: la de brand.ts, con los cambios guardados en localStorage.
*/

const KEY = 'shop.v1'

/** La pastelería del modo muestra. La usan también el link público y sus fotos. */
export function readStoredShop(): Shop {
  const defaults: Shop = { id: brand.slug, name: brand.name, slug: brand.slug, primaryColor: brand.primaryColor, logoPhotoId: null, setupCompleted: true }
  return { ...defaults, ...readJson<Partial<Shop>>(KEY) }
}

export async function getMyShop(): Promise<Shop> {
  if (isApiEnabled()) return apiRequest<Shop>('GET', '/shop')
  await simulateNetwork()
  requireCurrentUser()
  return readStoredShop()
}

/** Las mismas reglas de la API, para el modo muestra. Regresa el mensaje del primer error. */
export function brandError(input: BrandInput): string | undefined {
  if (!input.name.trim()) return 'Escribe el nombre de la pastelería.'
  if (input.name.trim().length > 120) return 'El nombre es demasiado largo.'
  if (!isValidSlug(input.slug.trim())) return 'El link solo puede llevar minúsculas sin acentos, números y guiones, hasta 50 letras.'
  const color = normalizeColor(input.primaryColor)
  if (!color) return 'El color no es válido.'
  if (!readableWithWhite(color)) return 'Ese color es muy claro: el texto blanco de los botones no se leería. Escoge uno más oscuro.'
  return undefined
}

export async function updateBrand(input: BrandInput): Promise<Shop> {
  if (isApiEnabled()) return apiRequest<Shop>('PUT', '/shop/brand', input)
  await simulateNetwork()
  requireOwner()
  const error = brandError(input)
  if (error) throw new ServiceError('invalid', error)
  const previous = readStoredShop()
  const saved: Shop = {
    id: previous.id,
    name: input.name.trim(),
    slug: input.slug.trim(),
    primaryColor: normalizeColor(input.primaryColor)!,
    logoPhotoId: input.logoPhotoId,
    setupCompleted: previous.setupCompleted,
  }
  writeJson(KEY, saved)
  // Igual que en la API: el logo anterior se borra cuando el nuevo ya quedó guardado.
  if (previous.logoPhotoId && previous.logoPhotoId !== saved.logoPhotoId) void deletePhoto(previous.logoPhotoId)
  return saved
}

const CACHE_KEY = 'brand.v1'

type CachedBrand = Pick<Shop, 'name' | 'primaryColor' | 'logoPhotoId'>

/**
 * La última marca que vio este dispositivo, en los dos modos. Sirve para pintar la pantalla de
 * entrada con la marca de la pastelería antes de saber quién va a entrar.
 */
export function readCachedBrand(): CachedBrand {
  const cached = readJson<CachedBrand>(CACHE_KEY)
  return cached ?? { name: brand.name, primaryColor: brand.primaryColor, logoPhotoId: null }
}

export function cacheBrand(value: CachedBrand): void {
  writeJson(CACHE_KEY, { name: value.name, primaryColor: value.primaryColor, logoPhotoId: value.logoPhotoId })
}

export async function completeSetup(): Promise<Shop> {
  if (isApiEnabled()) return apiRequest<Shop>('POST', '/shop/setup-complete')
  await simulateNetwork()
  requireOwner()
  const saved: Shop = { ...readStoredShop(), setupCompleted: true }
  writeJson(KEY, saved)
  return saved
}

/**
 * Solo modo muestra: al crear una cuenta, la pastelería queda sin configurar para que se vean
 * los pasos iniciales. Con la API, cada cuenta nueva trae su propia pastelería sin configurar.
 */
export function resetSetupForNewAccount(): void {
  writeJson(KEY, { ...readStoredShop(), setupCompleted: false })
}

/**
 * Borra la pastelería con sus pedidos, fotos, precios, catálogo y equipo. No se puede deshacer.
 * Después la sesión ya no sirve: quien llama debe sacar a la persona de la app.
 *
 * En modo muestra solo hay una pastelería, así que se borra todo lo guardado en este navegador
 * y la muestra vuelve a empezar con sus datos de ejemplo.
 */
export async function deleteMyShop(): Promise<void> {
  if (isApiEnabled()) return apiRequest<void>('DELETE', '/shop')
  await simulateNetwork()
  requireOwner()
  removeAll()
  await clearBlobs()
}
