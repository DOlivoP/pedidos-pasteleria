import { readStoredShop } from './shopService'
import type { OrderRequest, OrderRequestInput, PublicShop } from '../types/request'
import { dateKey, startOfDay } from '../utils/dates'
import { formatPhone, phoneDigits } from '../utils/phone'
import { linesTotal } from '../utils/lines'
import { currentAuthor, requireCurrentUser } from './authService'
import { requestFromDto, requestToDto, type OrderRequestDto, type OrderRequestInputDto } from './dto'
import { ServiceError } from './errors'
import { apiRequest, isApiEnabled } from './http'
import { newId, readJson, simulateNetwork, writeJson } from './mock/network'
import { createSampleRequests } from './mock/sampleRequests'
import { readVisibleCatalog } from './catalogService'
import { buildLine } from './mock/linePricing'
import { productFromDto, readStoredProducts, type ProductDto } from './productsService'

/*
  Solicitudes del link público. Las dos primeras funciones son públicas:
  las usa el cliente, sin sesión. Las demás son para la pastelería.
  Con la API:
    GET  /api/public/shops/{slug}           -> marca, productos y modelos visibles, y el envío (sin sesión)
    POST /api/public/shops/{slug}/requests  -> crea la solicitud (sin sesión, con límite por hora)
    GET  /api/requests                      -> la bandeja
    POST /api/requests/{id}/reject
  Aceptar no tiene endpoint propio: POST /api/orders con requestId crea el
  pedido y marca la solicitud en una sola transacción.
*/

// v2: desde la Fase 26 las solicitudes llevan renglones de productos.
const KEY = 'requests.v2'
const SEED_DAY_KEY = 'requests.seedDay'

function loadAll(): OrderRequestDto[] {
  const today = dateKey(new Date())
  const stored = readJson<OrderRequestDto[]>(KEY)
  if (stored && readJson<string>(SEED_DAY_KEY) === today) return stored
  const seeded = createSampleRequests(readStoredProducts(), readStoredShop().deliveryFee).map(requestToDto)
  saveAll(seeded)
  writeJson(SEED_DAY_KEY, today)
  return seeded
}

/** Las solicitudes guardadas en este navegador, sin esperar. Para las cuentas del Resumen en modo muestra. */
export function readStoredRequests(): OrderRequest[] {
  return loadAll().map(requestFromDto)
}

function saveAll(requests: OrderRequestDto[]): void {
  writeJson(KEY, requests)
}

function requireShop(slug: string): void {
  if (slug !== readStoredShop().slug) throw new ServiceError('not-found', 'No encontramos esta pastelería. Revisa el link.')
}

export async function getPublicShop(slug: string): Promise<PublicShop> {
  if (isApiEnabled()) {
    const dto = await apiRequest<Omit<PublicShop, 'products'> & { products: ProductDto[] }>('GET', `/public/shops/${encodeURIComponent(slug)}`, undefined, { auth: false })
    return { ...dto, products: dto.products.map(productFromDto) }
  }
  await simulateNetwork()
  requireShop(slug)
  const shop = readStoredShop()
  return {
    slug,
    name: shop.name,
    palette: shop.palette,
    logoPhotoId: shop.logoPhotoId,
    products: readStoredProducts().filter((p) => p.visible),
    catalog: readVisibleCatalog(),
    deliveryFee: shop.deliveryFee,
  }
}

/**
 * El cliente manda su solicitud. Los renglones y el precio aproximado se arman aquí con los
 * productos guardados: nunca se confía en un precio que mande el formulario. La API
 * además limita cuántas solicitudes manda una misma IP o teléfono por hora.
 */
export async function submitRequest(slug: string, input: OrderRequestInput): Promise<{ id: string }> {
  validate(input)
  if (isApiEnabled()) {
    const body: OrderRequestInputDto = { ...input, deliveryAt: input.deliveryAt.toISOString() }
    return apiRequest<{ id: string }>('POST', `/public/shops/${encodeURIComponent(slug)}/requests`, body, { auth: false })
  }
  await simulateNetwork()
  requireShop(slug)
  // El nombre del modelo lo pone el servidor; del cliente solo se toma el id.
  const model = input.modelId ? readVisibleCatalog().find((m) => m.id === input.modelId) : undefined
  if (input.modelId && !model) throw new ServiceError('invalid', 'Ese modelo ya no está disponible. Escoge otro.')
  // Solo productos visibles: el cliente no puede pedir uno que la pastelería ocultó.
  const products = readStoredProducts()
  const lines = input.lines.map((line) => buildLine(products, line, true))
  const shop = readStoredShop()
  const request: OrderRequest = {
    ...input,
    lines,
    customer: { name: input.customer.name.trim(), phone: formatPhone(input.customer.phone) },
    design: input.design.trim(),
    id: newId(),
    estimatedPrice: linesTotal(lines) + (input.delivery.method === 'delivery' ? shop.deliveryFee : 0),
    status: 'new',
    createdAt: new Date(),
    modelId: model?.id,
    modelName: model?.name,
  }
  saveAll([...loadAll(), requestToDto(request)])
  return { id: request.id }
}

function validate(input: OrderRequestInput): void {
  if (!input.customer.name.trim()) throw new ServiceError('invalid', 'Escribe tu nombre.')
  if (phoneDigits(input.customer.phone).length !== 10) throw new ServiceError('invalid', 'Escribe tu WhatsApp a 10 dígitos.')
  if (input.lines.length === 0) throw new ServiceError('invalid', 'Escoge al menos un producto.')
  if (input.lines.length > 20) throw new ServiceError('invalid', 'La solicitud tiene demasiados productos.')
  if (Number.isNaN(input.deliveryAt.getTime())) throw new ServiceError('invalid', 'Revisa la fecha de entrega.')
  // La pastelería necesita al menos un día para preparar el pedido.
  const tomorrow = startOfDay(new Date())
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (input.deliveryAt < tomorrow) throw new ServiceError('invalid', 'La entrega debe ser a partir de mañana.')
  if (input.delivery.method === 'delivery' && !input.delivery.address.trim()) throw new ServiceError('invalid', 'Escribe a dónde lo llevamos.')
}

/** La bandeja: primero las nuevas, de la más reciente a la más vieja. */
export async function getRequests(): Promise<OrderRequest[]> {
  if (isApiEnabled()) return (await apiRequest<OrderRequestDto[]>('GET', '/requests')).map(requestFromDto)
  await simulateNetwork()
  requireCurrentUser()
  return loadAll()
    .map(requestFromDto)
    .sort((a, b) => Number(b.status === 'new') - Number(a.status === 'new') || b.createdAt.getTime() - a.createdAt.getTime())
}

export async function rejectRequest(id: string): Promise<OrderRequest> {
  if (isApiEnabled()) return requestFromDto(await apiRequest<OrderRequestDto>('POST', `/requests/${id}/reject`))
  await simulateNetwork()
  const user = currentAuthor()
  return review(id, (r) => ({ ...r, status: 'rejected', reviewedBy: user, reviewedAt: new Date().toISOString() }))
}

/**
 * Marca una solicitud como aceptada. Solo la llama ordersService.createOrder,
 * en el mismo paso en que crea el pedido. Solo en modo muestra: con la API,
 * POST /api/orders con requestId hace las dos cosas.
 */
export function markAccepted(id: string, orderId: string): void {
  const user = currentAuthor()
  review(id, (r) => ({ ...r, status: 'accepted', orderId, reviewedBy: user, reviewedAt: new Date().toISOString() }))
}

/** Revisa que la solicitud exista y siga nueva antes de que se pueda crear el pedido. Regresa la solicitud. */
export function assertReviewable(id: string): OrderRequest {
  const request = loadAll().find((r) => r.id === id)
  if (!request) throw new ServiceError('not-found', 'No encontramos esta solicitud.')
  if (request.status !== 'new') throw new ServiceError('conflict', 'Esta solicitud ya se revisó.')
  return requestFromDto(request)
}

function review(id: string, apply: (request: OrderRequestDto) => OrderRequestDto): OrderRequest {
  assertReviewable(id)
  const requests = loadAll()
  const index = requests.findIndex((r) => r.id === id)
  requests[index] = apply(requests[index])
  saveAll(requests)
  return requestFromDto(requests[index])
}
