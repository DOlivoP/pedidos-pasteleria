import type { CatalogModel, CatalogModelInput } from '../types/catalog'
import { requireCurrentUser } from './authService'
import { ServiceError } from './errors'
import { apiRequest, isApiEnabled } from './http'
import { choose } from '../utils/linePrice'
import { loadModels, saveModels } from './mock/catalogStore'
import { newId, simulateNetwork } from './mock/network'
import { deletePhoto } from './photosService'
import { readStoredProducts } from './productsService'

/*
  El catálogo de modelos. Cada modelo es de un producto y guarda las opciones que lleva.
  El orden del arreglo es el orden en que se muestran.
  Con la API:
    GET    /api/catalog                -> todos los modelos
    POST   /api/catalog                -> crea uno
    PUT    /api/catalog/{id}           -> lo cambia
    DELETE /api/catalog/{id}           -> lo borra con su foto
    POST   /api/catalog/{id}/move      -> lo sube o baja un lugar
  Los visibles también salen en GET /api/public/shops/{slug}.
*/

const loadAll = loadModels
const saveAll = saveModels

function indexOf(models: CatalogModel[], id: string): number {
  const index = models.findIndex((m) => m.id === id)
  if (index === -1) throw new ServiceError('not-found', 'No encontramos este modelo.')
  return index
}

function clean(input: CatalogModelInput): CatalogModelInput {
  const name = input.name.trim()
  if (!name) throw new ServiceError('invalid', 'Escribe el nombre del modelo.')
  if (!input.photoId) throw new ServiceError('invalid', 'Agrega una foto del modelo.')
  if (!input.productId) throw new ServiceError('invalid', 'Escoge de qué producto es el modelo.')
  return { ...input, name, description: input.description.trim() }
}

/** En modo muestra, las mismas revisiones que CatalogService.apply en la API. Regresa las opciones en el orden de sus grupos. */
function checkOptions(input: CatalogModelInput): string[] {
  const product = readStoredProducts().find((p) => p.id === input.productId)
  if (!product) throw new ServiceError('invalid', 'Ese producto ya no existe. Recarga y vuelve a intentarlo.')
  const choice = choose(product, input.optionIds)
  if (choice.tooMany.length > 0) throw new ServiceError('invalid', `En ${product.name} solo se escoge una opción de ${choice.tooMany[0].name}.`)
  if (choice.unknownIds.length > 0) throw new ServiceError('invalid', `Una de las opciones ya no existe en ${product.name}. Recarga y vuelve a intentarlo.`)
  return choice.chosen.map((c) => c.option.id)
}

export async function getCatalog(): Promise<CatalogModel[]> {
  if (isApiEnabled()) return apiRequest<CatalogModel[]>('GET', '/catalog')
  await simulateNetwork()
  requireCurrentUser()
  return loadAll()
}

/** Un modelo, visible o no, para otros servicios del modo muestra (por ejemplo, al copiar su foto a un pedido). */
export function readModel(id: string): CatalogModel | undefined {
  return loadAll().find((m) => m.id === id)
}

/** Para el link público del modo muestra (lo usa requestsService). Solo los modelos visibles de productos visibles. */
export function readVisibleCatalog(): CatalogModel[] {
  const shown = new Set(readStoredProducts().filter((p) => p.visible).map((p) => p.id))
  return loadAll().filter((m) => m.visible && shown.has(m.productId))
}

export async function createModel(input: CatalogModelInput): Promise<CatalogModel> {
  if (isApiEnabled()) return apiRequest<CatalogModel>('POST', '/catalog', clean(input))
  await simulateNetwork()
  requireCurrentUser()
  const optionIds = checkOptions(input)
  const model: CatalogModel = { ...clean(input), optionIds, id: newId() }
  saveAll([...loadAll(), model])
  return model
}

export async function updateModel(id: string, input: CatalogModelInput): Promise<CatalogModel> {
  // El servidor borra la foto anterior si cambió.
  if (isApiEnabled()) return apiRequest<CatalogModel>('PUT', `/catalog/${encodeURIComponent(id)}`, clean(input))
  await simulateNetwork()
  requireCurrentUser()
  const optionIds = checkOptions(input)
  const models = loadAll()
  const index = indexOf(models, id)
  const previous = models[index]
  models[index] = { ...clean(input), optionIds, id }
  saveAll(models)
  // Si cambió la foto, la anterior ya no la usa nadie.
  if (previous.photoId !== models[index].photoId) await deletePhoto(previous.photoId)
  return models[index]
}

export async function deleteModel(id: string): Promise<void> {
  if (isApiEnabled()) return apiRequest<void>('DELETE', `/catalog/${encodeURIComponent(id)}`)
  await simulateNetwork()
  requireCurrentUser()
  const models = loadAll()
  const [removed] = models.splice(indexOf(models, id), 1)
  saveAll(models)
  await deletePhoto(removed.photoId)
}

/** Sube (-1) o baja (+1) un modelo un lugar. En las orillas no hace nada. */
export async function moveModel(id: string, direction: -1 | 1): Promise<CatalogModel[]> {
  if (isApiEnabled()) return apiRequest<CatalogModel[]>('POST', `/catalog/${encodeURIComponent(id)}/move`, { direction })
  await simulateNetwork()
  requireCurrentUser()
  const models = loadAll()
  const from = indexOf(models, id)
  const to = from + direction
  if (to >= 0 && to < models.length) {
    ;[models[from], models[to]] = [models[to], models[from]]
    saveAll(models)
  }
  return models
}
