import type { OptionGroup, Product, ProductInput } from '../types/product'
import { requireCurrentUser, requireOwner } from './authService'
import { ServiceError } from './errors'
import { apiRequest, isApiEnabled } from './http'
import { loadModels, saveModels } from './mock/catalogStore'
import { createDefaultProducts } from './mock/defaultProducts'
import { newId, readJson, simulateNetwork, writeJson } from './mock/network'
import { deletePhoto } from './photosService'

/*
  Los productos de la pastelería. El orden del arreglo es el orden en que se muestran.
  Con la API:
    GET    /api/products            -> todos, visibles y ocultos
    POST   /api/products            -> crea uno al final. Solo la dueña
    PUT    /api/products/{id}       -> lo cambia completo. Solo la dueña
    DELETE /api/products/{id}       -> lo borra con sus modelos y fotos. Solo la dueña
  Los visibles también salen en GET /api/public/shops/{slug}.
  Sin API, viven en localStorage.
*/

const KEY = 'products.v1'

/** La API puede mandar null en la categoría o la descripción de productos viejos. */
/** Como llega de la API: sin categoría ni descripción viene null. */
export type ProductDto = Omit<Product, 'category' | 'description'> & { category: string | null; description: string | null }

export function productFromDto(dto: ProductDto): Product {
  return { ...dto, category: dto.category ?? '', description: dto.description ?? '' }
}

/** Para otros servicios del modo muestra (catálogo, link). Las pantallas usan getProducts. */
export function readStoredProducts(): Product[] {
  const stored = readJson<Product[]>(KEY)
  if (stored) return stored
  // La primera vez se crean los de ejemplo, con ids nuevos.
  const products = createDefaultProducts().map((input) => withIds(input, undefined))
  writeJson(KEY, products)
  return products
}

function saveAll(products: Product[]): void {
  writeJson(KEY, products)
}

function indexOf(products: Product[], id: string): number {
  const index = products.findIndex((p) => p.id === id)
  if (index === -1) throw new ServiceError('not-found', 'No encontramos este producto. Puede que alguien lo haya borrado.')
  return index
}

export async function getProducts(): Promise<Product[]> {
  if (isApiEnabled()) return (await apiRequest<ProductDto[]>('GET', '/products')).map(productFromDto)
  await simulateNetwork()
  requireCurrentUser()
  return readStoredProducts()
}

export async function createProduct(input: ProductInput): Promise<Product> {
  const clean = normalize(input)
  validate(clean)
  if (isApiEnabled()) return productFromDto(await apiRequest<ProductDto>('POST', '/products', clean))
  await simulateNetwork()
  requireOwner()
  const products = readStoredProducts()
  checkName(products, clean.name, undefined)
  const product = withIds(clean, undefined)
  saveAll([...products, product])
  return product
}

export async function updateProduct(id: string, input: ProductInput): Promise<Product> {
  const clean = normalize(input)
  validate(clean)
  // El servidor borra la foto anterior si cambió.
  if (isApiEnabled()) return productFromDto(await apiRequest<ProductDto>('PUT', `/products/${encodeURIComponent(id)}`, clean))
  await simulateNetwork()
  requireOwner()
  const products = readStoredProducts()
  const index = indexOf(products, id)
  const previous = products[index]
  checkName(products, clean.name, id)
  products[index] = withIds(clean, previous)
  saveAll(products)
  if (previous.photoId && previous.photoId !== clean.photoId) await deletePhoto(previous.photoId)
  return products[index]
}

/** Borra el producto con sus modelos del catálogo y las fotos de todos. Los pedidos conservan su copia. */
export async function deleteProduct(id: string): Promise<void> {
  if (isApiEnabled()) return apiRequest<void>('DELETE', `/products/${encodeURIComponent(id)}`)
  await simulateNetwork()
  requireOwner()
  const products = readStoredProducts()
  const [removed] = products.splice(indexOf(products, id), 1)
  saveAll(products)
  const models = loadModels()
  saveModels(models.filter((m) => m.productId !== removed.id))
  const photoIds = [...models.filter((m) => m.productId === removed.id).map((m) => m.photoId), removed.photoId]
  for (const photoId of photoIds) if (photoId) await deletePhoto(photoId)
}

/** Quita espacios de los nombres, como hace la API. */
function normalize(input: ProductInput): ProductInput {
  return {
    ...input,
    name: input.name.trim(),
    category: input.category.trim(),
    description: input.description.trim(),
    groups: input.groups.map((group) => ({ ...group, name: group.name.trim(), options: group.options.map((option) => ({ ...option, name: option.name.trim() })) })),
  }
}

/** Las mismas reglas que ProductInput y ProductService en la API, con los mismos mensajes. */
function validate(input: ProductInput): void {
  if (!input.name) throw new ServiceError('invalid', 'Escribe el nombre del producto.')
  const prices = [input.basePrice, ...input.groups.flatMap((g) => g.options.map((o) => o.price))]
  if (prices.some((n) => n < 0)) throw new ServiceError('invalid', 'Los precios no pueden ser negativos.')
  if (prices.some((n) => !Number.isInteger(n))) throw new ServiceError('invalid', 'Los precios deben ser pesos enteros.')
  for (const group of input.groups) {
    if (!group.name) throw new ServiceError('invalid', 'Hay un grupo sin nombre.')
    if (group.options.length === 0) throw new ServiceError('invalid', 'Cada grupo necesita al menos una opción.')
    if (group.options.some((o) => !o.name)) throw new ServiceError('invalid', 'Hay una opción sin nombre.')
  }
  const setters = input.groups.filter((g) => g.setsPrice)
  if (setters.length > 1) throw new ServiceError('invalid', 'Solo un grupo puede definir el precio.')
  if (setters.some((g) => !g.required || g.multiple)) throw new ServiceError('invalid', 'El grupo que define el precio debe ser obligatorio y de una sola opción.')
}

function checkName(products: Product[], name: string, id: string | undefined): void {
  const lower = name.toLocaleLowerCase('es-MX')
  if (products.some((p) => p.id !== id && p.name.toLocaleLowerCase('es-MX') === lower)) {
    throw new ServiceError('conflict', `Ya tienes un producto que se llama ${name}.`)
  }
}

/**
 * Pone id a lo nuevo y conserva el de lo que ya existía, como Product.replaceGroups en la API.
 * Un id que no es de este producto significa que la pantalla estaba vieja.
 */
function withIds(input: ProductInput, previous: Product | undefined): Product {
  const changed = () => new ServiceError('invalid', 'El producto cambió mientras lo editabas. Recarga y vuelve a intentarlo.')
  const groups: OptionGroup[] = input.groups.map((group) => {
    const existing = group.id ? previous?.groups.find((g) => g.id === group.id) : undefined
    if (group.id && !existing) throw changed()
    return {
      ...group,
      id: existing?.id ?? newId(),
      options: group.options.map((option) => {
        if (option.id && !existing?.options.some((o) => o.id === option.id)) throw changed()
        return { ...option, id: option.id ?? newId() }
      }),
    }
  })
  return { ...input, id: previous?.id ?? newId(), groups }
}
