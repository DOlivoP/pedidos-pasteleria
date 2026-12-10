import { beforeEach, describe, expect, it } from 'vitest'
import { requestLoginCode, verifyCode } from './authService'
import { getPriceList, updatePriceList } from './pricesService'

beforeEach(async () => {
  window.localStorage.clear()
  const { demoCode } = await requestLoginCode('ana@ejemplo.com')
  await verifyCode('ana@ejemplo.com', demoCode!)
})

describe('pricesService', () => {
  it('la primera vez regresa los precios de ejemplo', async () => {
    const list = await getPriceList()
    expect(list.cakePerPerson.round).toBeGreaterThan(0)
    expect(list.flavors.length).toBeGreaterThan(0)
  })

  it('guarda los cambios y quita renglones vacíos', async () => {
    const list = await getPriceList()
    await updatePriceList({ ...list, cupcake: 35, extras: [...list.extras, { name: '  Piñata ', price: 300 }, { name: ' ', price: 0 }] })
    const saved = await getPriceList()
    expect(saved.cupcake).toBe(35)
    expect(saved.extras.at(-1)).toEqual({ name: 'Piñata', price: 300 })
    expect(saved.extras).toHaveLength(list.extras.length + 1)
  })

  it('rechaza montos negativos o con centavos', async () => {
    const list = await getPriceList()
    await expect(updatePriceList({ ...list, delivery: -1 })).rejects.toMatchObject({ code: 'invalid' })
    await expect(updatePriceList({ ...list, cupcake: 30.5 })).rejects.toMatchObject({ code: 'invalid' })
  })

  it('rechaza nombres repetidos', async () => {
    const list = await getPriceList()
    await expect(updatePriceList({ ...list, flavors: [...list.flavors, { name: 'vainilla', extraPerPortion: 0 }] })).rejects.toMatchObject({
      message: 'El sabor "Vainilla" está repetido.',
    })
  })
})
