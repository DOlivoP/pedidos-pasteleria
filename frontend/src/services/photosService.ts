import { brand } from '../config/brand'
import { requireCurrentUser } from './authService'
import { ServiceError } from './errors'
import { newId, simulateNetwork } from './mock/network'
import { deleteBlob, getBlob, putBlob } from './mock/photoStore'

/*
  Fotos: del catálogo, de referencia del cliente y de los pedidos.
  Los pedidos, solicitudes y modelos solo guardan el id de la foto; el archivo
  vive aparte, como en el backend.
  TODO backend:
    POST   /api/photos                          -> sube una foto (multipart), regresa el id
    POST   /api/public/shops/{slug}/photos      -> la foto de referencia del cliente, sin sesión
    GET    /api/photos/{id}                     -> la imagen
    DELETE /api/photos/{id}
  Los archivos irían a un almacenamiento de objetos (por ejemplo, MinIO en desarrollo)
  y la tabla guardaría solo la ruta.
*/

/** Después de comprimirla, una foto no debería pesar más que esto. */
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024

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

export async function uploadPhoto(blob: Blob): Promise<string> {
  await simulateNetwork()
  requireCurrentUser()
  return store(blob)
}

/** La foto de referencia que sube el cliente desde el link. TODO backend: limitar por IP como las solicitudes. */
export async function uploadPublicPhoto(slug: string, blob: Blob): Promise<string> {
  await simulateNetwork()
  if (slug !== brand.slug) throw new ServiceError('not-found', 'No encontramos esta pastelería. Revisa el link.')
  return store(blob)
}

/**
 * Una dirección para mostrar la foto en un <img>. En el modo muestra es un
 * "blob:" que hay que liberar con URL.revokeObjectURL al dejar de usarla.
 */
export async function getPhotoUrl(id: string): Promise<string> {
  const blob = await getBlob(id)
  if (!blob) throw new ServiceError('not-found', 'No encontramos esta foto.')
  return URL.createObjectURL(blob)
}

/**
 * Hace una copia con otro id. Se usa cuando una foto pasa de una solicitud o
 * un modelo a un pedido, para que borrar uno no deje al otro sin foto.
 */
export async function copyPhoto(id: string): Promise<string> {
  const blob = await getBlob(id)
  if (!blob) throw new ServiceError('not-found', 'No encontramos esta foto.')
  const copy = newId()
  await putBlob(copy, blob)
  return copy
}

export async function deletePhoto(id: string): Promise<void> {
  await deleteBlob(id)
}
