import type { CatalogModel } from '../../types/catalog'
import { readJson, writeJson } from './network'

/*
  Donde guarda el catálogo el modo muestra. Vive aparte de catalogService porque
  productsService también lo necesita: al borrar un producto se borran sus modelos.
  La clave es v2 porque los modelos de antes (con pasteles y cupcakes) ya no aplican.
*/

const KEY = 'catalog.v2'

export function loadModels(): CatalogModel[] {
  return readJson<CatalogModel[]>(KEY) ?? []
}

/** Si este navegador ya guardó un catálogo, aunque esté vacío. */
export function hasStoredModels(): boolean {
  return readJson(KEY) !== undefined
}

export function saveModels(models: CatalogModel[]): void {
  writeJson(KEY, models)
}
