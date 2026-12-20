import { beforeEach, describe, expect, it } from 'vitest'
import { requestLoginCode, verifyCode } from './authService'
import { applyTemplates, hasTemplate, PRODUCT_TEMPLATES, templatePlan } from './productTemplates'
import { createProduct, getProducts, updateProduct } from './productsService'

const byKey = (key: string) => PRODUCT_TEMPLATES.find((t) => t.key === key)!

beforeEach(async () => {
  window.localStorage.clear()
  const { demoCode } = await requestLoginCode('ana@ejemplo.com')
  await verifyCode('ana@ejemplo.com', demoCode!)
})

describe('plantillas de productos', () => {
  it('una cuenta nueva ya tiene pasteles y cupcakes marcados', async () => {
    const products = await getProducts()
    expect(PRODUCT_TEMPLATES.filter((t) => hasTemplate(t, products)).map((t) => t.key)).toEqual(['pasteles', 'cupcakes'])
  })

  it('crea lo que se marcó y borra lo de ejemplo que se desmarcó', async () => {
    const plan = templatePlan(['pasteles', 'pays'], await getProducts())
    expect(plan.create.map((p) => p.name)).toEqual(['Pay'])
    expect(plan.remove.map((p) => p.name)).toEqual(['Cupcakes'])
  })

  it('no toca los productos que la dueña agregó por su cuenta', async () => {
    await createProduct({ ...byKey('pays').products[0], name: 'Brownies' })
    await applyTemplates([], await getProducts())
    expect((await getProducts()).map((p) => p.name)).toEqual(['Brownies'])
  })

  it('si ya existe un producto con ese nombre, no lo repite', async () => {
    await createProduct({ ...byKey('pays').products[0], name: ' pay ' })
    await applyTemplates(['pasteles', 'cupcakes', 'pays'], await getProducts())
    expect((await getProducts()).filter((p) => p.name.toLowerCase() === 'pay')).toHaveLength(1)
  })

  it('al volver a guardar no repite los productos a los que ya les cambiaron el nombre', async () => {
    const pastel = (await getProducts()).find((p) => p.name.startsWith('Pastel'))!
    await updateProduct(pastel.id, { ...pastel, name: 'Pastel de la casa' })
    const before = (await getProducts()).map((p) => p.name)
    await applyTemplates(['pasteles', 'cupcakes'], await getProducts(), ['pasteles', 'cupcakes'])
    expect((await getProducts()).map((p) => p.name)).toEqual(before)
  })

  it('al volver a guardar solo aplica las plantillas que cambiaron', async () => {
    const products = (await getProducts()).filter((p) => !p.name.startsWith('Pastel'))
    const plan = templatePlan(['pasteles', 'pays'], products, ['pasteles', 'cupcakes'])
    expect(plan.create.map((p) => p.name)).toEqual(['Pay'])
    expect(plan.remove.map((p) => p.name)).toEqual(['Cupcakes'])
  })

  it('cada plantilla trae productos válidos para el servicio', async () => {
    await applyTemplates(PRODUCT_TEMPLATES.map((t) => t.key), await getProducts())
    expect(await getProducts()).toHaveLength(PRODUCT_TEMPLATES.reduce((n, t) => n + t.products.length, 0))
  })
})
