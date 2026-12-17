import { brand } from '../config/brand'
import { isPaletteId, paletteFromLegacyColor, type PaletteId } from '../config/palettes'
import { isValidSlug } from '../utils/brandRules'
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
  /** La paleta de colores de la app (config/palettes.ts). */
  palette: PaletteId
  /** La foto del logo. Sin logo, la app dibuja la inicial del nombre. */
  logoPhotoId: string | null
  /** Si la dueña ya terminó o saltó la configuración inicial. Mientras sea false, la app se la muestra al entrar. */
  setupCompleted: boolean
  /** Lo que cuesta llevar un pedido a domicilio, en pesos. Se suma al precio sugerido. */
  deliveryFee: number
}

export type BrandInput = Omit<Shop, 'id' | 'setupCompleted' | 'deliveryFee'>

/*
  Con la API:
    GET /api/shop         -> la pastelería y su marca
    PUT /api/shop/brand   -> cambia nombre, link, paleta y logo. Solo la dueña (403); 409 si otra pastelería ya usa el link
    PUT /api/shop/delivery-fee -> cambia lo que cuesta el envío. Solo la dueña (403)
    POST /api/shop/setup-complete -> marca la configuración inicial como terminada. Solo la dueña (403)
    DELETE /api/shop      -> borra la pastelería con todos sus datos. Solo un admin (403)
  En modo muestra solo hay una pastelería: la de brand.ts, con los cambios guardados en localStorage.
*/

const KEY = 'shop.v1'

/** Lo que guardaba este navegador antes de las paletas: un color en lugar de la paleta. */
type Legacy = { primaryColor?: string }

/** La paleta guardada, o la que corresponde al color que se guardaba antes. */
function storedPalette(stored: { palette?: unknown } & Legacy): PaletteId {
  return isPaletteId(stored.palette) ? stored.palette : paletteFromLegacyColor(stored.primaryColor)
}

/** La pastelería del modo muestra. La usan también el link público y sus fotos. */
export function readStoredShop(): Shop {
  const defaults: Shop = { id: brand.slug, name: brand.name, slug: brand.slug, palette: brand.palette, logoPhotoId: null, setupCompleted: true, deliveryFee: 80 }
  const stored = readJson<Partial<Shop> & Legacy>(KEY)
  if (!stored) return defaults
  // El color viejo solo sirve para escoger la paleta; no se queda en la pastelería.
  const { primaryColor, ...rest } = stored
  return { ...defaults, ...rest, palette: storedPalette({ palette: rest.palette, primaryColor }) }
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
  if (!isPaletteId(input.palette)) return 'Escoge una de las paletas.'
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
    palette: input.palette,
    logoPhotoId: input.logoPhotoId,
    setupCompleted: previous.setupCompleted,
    deliveryFee: previous.deliveryFee,
  }
  writeJson(KEY, saved)
  // Igual que en la API: el logo anterior se borra cuando el nuevo ya quedó guardado.
  if (previous.logoPhotoId && previous.logoPhotoId !== saved.logoPhotoId) void deletePhoto(previous.logoPhotoId)
  return saved
}

/** Las mismas reglas que DeliveryFeeInput en la API. */
export function deliveryFeeError(fee: number): string | undefined {
  if (!Number.isFinite(fee)) return 'Falta el costo de envío.'
  if (fee < 0) return 'El costo de envío no puede ser negativo.'
  if (!Number.isInteger(fee) || fee >= 100_000_000) return 'El costo de envío debe ser en pesos enteros.'
  return undefined
}

export async function updateDeliveryFee(deliveryFee: number): Promise<Shop> {
  const error = deliveryFeeError(deliveryFee)
  if (error) throw new ServiceError('invalid', error)
  if (isApiEnabled()) return apiRequest<Shop>('PUT', '/shop/delivery-fee', { deliveryFee })
  await simulateNetwork()
  requireOwner()
  const saved: Shop = { ...readStoredShop(), deliveryFee }
  writeJson(KEY, saved)
  return saved
}

const CACHE_KEY = 'brand.v1'

type CachedBrand = Pick<Shop, 'name' | 'palette' | 'logoPhotoId'>

/**
 * La última marca que vio este dispositivo, en los dos modos. Sirve para pintar la pantalla de
 * entrada con la marca de la pastelería antes de saber quién va a entrar.
 */
export function readCachedBrand(): CachedBrand {
  const cached = readJson<Omit<CachedBrand, 'palette'> & { palette?: unknown } & Legacy>(CACHE_KEY)
  if (!cached) return neutralBrand()
  return { name: cached.name, palette: storedPalette(cached), logoPhotoId: cached.logoPhotoId }
}

/** La marca neutral de brand.ts, para cuando la del dispositivo ya no corresponde a nadie. */
export function neutralBrand(): CachedBrand {
  return { name: brand.name, palette: brand.palette, logoPhotoId: null }
}

export function cacheBrand(value: CachedBrand): void {
  writeJson(CACHE_KEY, { name: value.name, palette: value.palette, logoPhotoId: value.logoPhotoId })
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
 * Borra la pastelería con sus pedidos, fotos, productos, catálogo y equipo. No se puede deshacer.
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
