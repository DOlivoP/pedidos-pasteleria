import type { PriceList } from '../types/prices'
import { requireCurrentUser } from './authService'
import { ServiceError } from './errors'
import { apiRequest, isApiEnabled } from './http'
import { readJson, simulateNetwork, writeJson } from './mock/network'
import { createDefaultPriceList } from './mock/priceList'

/*
  La lista de precios de la pastelería.
  Con la API:
    GET /api/price-list  -> la lista (la de ejemplo si la pastelería no ha guardado una)
    PUT /api/price-list  -> la reemplaza completa
  Sin API, vive en localStorage.
  TODO backend: cuando haya roles, solo la dueña puede guardarla.
*/

const KEY = 'priceList.v1'

export async function getPriceList(): Promise<PriceList> {
  if (isApiEnabled()) return apiRequest<PriceList>('GET', '/price-list')
  await simulateNetwork()
  requireCurrentUser()
  return readStoredPriceList()
}

/** Para otros servicios en modo muestra (el link público también usa la lista). Las pantallas usan getPriceList. */
export function readStoredPriceList(): PriceList {
  return readJson<PriceList>(KEY) ?? createDefaultPriceList()
}

export async function updatePriceList(list: PriceList): Promise<PriceList> {
  // Las mismas reglas corren aquí y en la API: aquí para avisar sin esperar al servidor.
  const clean = normalize(list)
  validate(clean)
  if (isApiEnabled()) return apiRequest<PriceList>('PUT', '/price-list', clean)
  await simulateNetwork()
  requireCurrentUser()
  writeJson(KEY, clean)
  return clean
}

/** Quita espacios de los nombres y renglones vacíos que la persona dejó sin llenar. */
function normalize(list: PriceList): PriceList {
  const named = <T extends { name: string }>(rows: T[]) => rows.map((r) => ({ ...r, name: r.name.trim() })).filter((r) => r.name)
  return { ...list, flavors: named(list.flavors), fillings: named(list.fillings), extras: named(list.extras) }
}

/** Las mismas reglas que PriceListService en la API, con los mismos mensajes. */
function validate(list: PriceList): void {
  const amounts = [
    list.cakePerPerson.round,
    list.cakePerPerson.sheet,
    list.extraTier,
    list.cupcake,
    list.individual,
    list.delivery,
    ...Object.values(list.decoration),
    ...list.flavors.map((f) => f.extraPerPortion),
    ...list.fillings.map((f) => f.extraPerPortion),
    ...list.extras.map((e) => e.price),
  ]
  if (amounts.some((n) => !Number.isInteger(n) || n < 0)) throw new ServiceError('invalid', 'Los precios deben ser pesos enteros, sin negativos.')
  if (!(list.cakePerPerson.round > 0 && list.cakePerPerson.sheet > 0 && list.cupcake > 0 && list.individual > 0)) {
    throw new ServiceError('invalid', 'El precio por persona y por pieza debe ser mayor a cero.')
  }
  for (const [rows, what] of [[list.flavors, 'sabor'], [list.fillings, 'relleno'], [list.extras, 'extra']] as const) {
    const names = rows.map((r) => r.name.toLocaleLowerCase('es-MX'))
    const repeated = names.find((n, i) => names.indexOf(n) !== i)
    if (repeated) throw new ServiceError('invalid', `El ${what} "${rows[names.indexOf(repeated)].name}" está repetido.`)
  }
}
