import { readStoredShop } from './shopService'
import { requireCurrentUser } from './authService'
import { ServiceError } from './errors'
import { apiBlob, apiRequest, isApiEnabled } from './http'
import { newId, simulateNetwork } from './mock/network'
import { deleteBlob, getBlob, putBlob } from './mock/photoStore'

/*
  Fotos: del catálogo, de referencia del cliente y de los pedidos.
  Los pedidos, solicitudes y modelos solo guardan el id de la foto; el archivo vive aparte.
  Con la API:
    POST   /api/photos                      -> sube una foto (multipart), regresa el id
    POST   /api/public/shops/{slug}/photos  -> la foto de referencia del cliente, sin sesión
    GET    /api/photos/{id}                 -> la imagen
    POST   /api/photos/{id}/copy            -> una copia, por ejemplo para pasar la foto de un pedido al catálogo
    DELETE /api/photos/{id}                 -> solo si nadie la usa
  En el modo muestra viven en IndexedDB (mock/photoStore).
*/

/** Lo mismo que acepta el servidor. Una foto reducida en el navegador pesa unos 300 KB. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024

function validate(blob: Blob): void {
  if (!blob.type.startsWith('image/')) throw new ServiceError('invalid', 'El archivo no es una imagen.')
  if (blob.size > MAX_PHOTO_BYTES) throw new ServiceError('invalid', 'La foto pesa demasiado. Prueba con otra.')
}

async function store(blob: Blob): Promise<string> {
  validate(blob)
  const id = newId()
  await putBlob(id, blob)
  return id
}

/** El archivo en el formato con el que los navegadores mandan archivos (multipart/form-data). */
export function photoForm(blob: Blob): FormData {
  const form = new FormData()
  form.append('file', blob, 'foto.jpg')
  return form
}

export async function uploadPhoto(blob: Blob): Promise<string> {
  if (isApiEnabled()) {
    validate(blob)
    return (await apiRequest<{ id: string }>('POST', '/photos', photoForm(blob))).id
  }
  await simulateNetwork()
  requireCurrentUser()
  return store(blob)
}

/** La foto de referencia que sube el cliente desde el link. La API la limita por IP, como las solicitudes. */
export async function uploadPublicPhoto(slug: string, blob: Blob): Promise<string> {
  if (isApiEnabled()) {
    validate(blob)
    const path = `/public/shops/${encodeURIComponent(slug)}/photos`
    return (await apiRequest<{ id: string }>('POST', path, photoForm(blob), { auth: false })).id
  }
  await simulateNetwork()
  if (slug !== readStoredShop().slug) throw new ServiceError('not-found', 'No encontramos esta pastelería. Revisa el link.')
  return store(blob)
}

/**
 * Una dirección para mostrar la foto en un <img>. Es un "blob:" que hay que liberar con
 * URL.revokeObjectURL al dejar de usarla.
 *
 * Con la API, la foto se pide con fetch y no con <img src>, porque <img> no puede mandar el
 * token. isPublic es para el link de clientes: ahí nunca se manda (ver auth en http.ts).
 */
export async function getPhotoUrl(id: string, { isPublic = false }: { isPublic?: boolean } = {}): Promise<string> {
  if (isApiEnabled()) return URL.createObjectURL(await apiBlob(`/photos/${encodeURIComponent(id)}`, { auth: !isPublic }))
  const blob = await getBlob(id)
  if (!blob) throw new ServiceError('not-found', 'No encontramos esta foto.')
  return URL.createObjectURL(blob)
}

/**
 * Hace una copia con otro id. Se usa cuando una foto pasa de una solicitud o
 * un modelo a un pedido, para que borrar uno no deje al otro sin foto.
 */
export async function copyPhoto(id: string): Promise<string> {
  if (isApiEnabled()) return (await apiRequest<{ id: string }>('POST', `/photos/${encodeURIComponent(id)}/copy`)).id
  const blob = await getBlob(id)
  if (!blob) throw new ServiceError('not-found', 'No encontramos esta foto.')
  const copy = newId()
  await putBlob(copy, blob)
  return copy
}

/**
 * Borra una foto. Con la API solo sirve para las que nadie usa (por ejemplo, la de un modelo que
 * no se guardó): las de un modelo o pedido las borra el servidor junto con él.
 */
export async function deletePhoto(id: string): Promise<void> {
  if (isApiEnabled()) return apiRequest<void>('DELETE', `/photos/${encodeURIComponent(id)}`)
  await deleteBlob(id)
}
