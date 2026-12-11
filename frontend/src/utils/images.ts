/*
  Reduce las fotos en el navegador antes de guardarlas. Una foto de celular
  pesa entre 3 y 8 MB; a 1200 px en JPEG queda en unos 150 a 300 KB y se ve
  bien en cualquier pantalla de la app.
*/

export const MAX_SIDE = 1200

/** El tamaño que cabe en un cuadro de `max` por `max` sin deformar la foto. Nunca la agranda. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/** Redibuja la foto más chica en un canvas y la regresa como JPEG. Solo funciona en el navegador. */
/** type: JPEG para fotos; PNG para logos, porque conserva el fondo transparente. */
export async function compressImage(file: Blob, max = MAX_SIDE, quality = 0.8, type: 'image/jpeg' | 'image/png' = 'image/jpeg'): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('El archivo no es una imagen.')
  // imageOrientation respeta si la foto se tomó con el celular de lado.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const { width, height } = fitWithin(bitmap.width, bitmap.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('El navegador no pudo procesar la foto.')
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('El navegador no pudo procesar la foto.'))), type, quality)
  })
}
