import { beforeEach, describe, expect, it } from 'vitest'
import { brand } from '../config/brand'
import { getBlob } from './mock/photoStore'
import { requestLoginCode, verifyCode } from './authService'
import { copyPhoto, deletePhoto, MAX_PHOTO_BYTES, uploadPhoto, uploadPublicPhoto } from './photosService'

const jpeg = (size = 10) => new Blob([new Uint8Array(size)], { type: 'image/jpeg' })

beforeEach(async () => {
  window.localStorage.clear()
  const { demoCode } = await requestLoginCode('ana@ejemplo.com')
  await verifyCode('ana@ejemplo.com', demoCode!)
})

describe('photosService', () => {
  it('guarda una foto y la regresa por su id', async () => {
    const id = await uploadPhoto(jpeg(20))
    expect((await getBlob(id))?.size).toBe(20)
  })

  it('rechaza lo que no es imagen o pesa demasiado', async () => {
    await expect(uploadPhoto(new Blob(['hola'], { type: 'text/plain' }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(uploadPhoto(jpeg(MAX_PHOTO_BYTES + 1))).rejects.toMatchObject({ code: 'invalid' })
  })

  it('el cliente sube su foto sin sesión, solo con un link válido', async () => {
    expect(await uploadPublicPhoto(brand.slug, jpeg())).toBeTruthy()
    await expect(uploadPublicPhoto('otra', jpeg())).rejects.toMatchObject({ code: 'not-found' })
  })

  it('una copia sigue existiendo aunque se borre la original', async () => {
    const id = await uploadPhoto(jpeg(5))
    const copy = await copyPhoto(id)
    await deletePhoto(id)
    expect(await getBlob(id)).toBeUndefined()
    expect((await getBlob(copy))?.size).toBe(5)
  })
})
