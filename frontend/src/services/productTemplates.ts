import type { Product, ProductInput } from '../types/product'
import { createDefaultProducts } from './mock/defaultProducts'
import { createProduct, deleteProduct } from './productsService'

/*
  Las plantillas del paso "¿Qué vendes?" de la configuración inicial. Cada una trae uno o más
  productos con opciones y precios de ejemplo, para que la pastelería tome su primer pedido el
  mismo día y luego los ajuste en Productos. Los precios son inventados.

  Pasteles y Cupcakes son los mismos que DefaultProducts en la API, que ya los crea al abrir la
  cuenta. Las demás se crean con POST /api/products, como cualquier producto.
*/

export type ProductTemplate = {
  key: string
  name: string
  /** Lo que trae, en una línea. */
  description: string
  products: ProductInput[]
}

function product(name: string, category: string, basePrice: number, groups: ProductInput['groups']): ProductInput {
  return { name, category, description: '', photoId: null, basePrice, visible: true, groups }
}

const defaults = createDefaultProducts()
const byName = (name: string) => defaults.filter((p) => p.name.startsWith(name))

export const PRODUCT_TEMPLATES: ProductTemplate[] = [
  { key: 'pasteles', name: 'Pasteles', description: 'Tamaño, sabor, relleno y extras', products: byName('Pastel') },
  { key: 'cupcakes', name: 'Cupcakes', description: 'Por pieza, con sabor y relleno', products: byName('Cupcakes') },
  {
    key: 'galletas',
    name: 'Galletas decoradas',
    description: 'Por pieza, con diseño',
    products: [
      product('Galletas decoradas', 'Galletas', 25, [
        { name: 'Diseño', required: true, multiple: false, setsPrice: false, options: [{ name: 'Sencillo', price: 0 }, { name: 'Personalizado', price: 15 }] },
      ]),
    ],
  },
  {
    key: 'pays',
    name: 'Pays',
    description: 'Queso, limón, manzana',
    products: [
      product('Pay', 'Pays', 0, [
        { name: 'Tamaño', required: true, multiple: false, setsPrice: true, options: [{ name: 'Chico', price: 280 }, { name: 'Grande', price: 420 }] },
        { name: 'Sabor', required: true, multiple: false, setsPrice: false, options: [{ name: 'Queso', price: 0 }, { name: 'Limón', price: 0 }, { name: 'Manzana', price: 20 }] },
      ]),
    ],
  },
  {
    key: 'gelatinas',
    name: 'Gelatinas',
    description: 'Tamaño y sabor',
    products: [
      product('Gelatina', 'Gelatinas', 0, [
        { name: 'Tamaño', required: true, multiple: false, setsPrice: true, options: [{ name: 'Chica', price: 180 }, { name: 'Grande', price: 320 }] },
        { name: 'Sabor', required: false, multiple: false, setsPrice: false, options: [{ name: 'Mosaico', price: 0 }, { name: 'Fresa', price: 0 }, { name: 'Rompope', price: 0 }] },
      ]),
    ],
  },
  {
    key: 'mesa',
    name: 'Mesa de postres',
    description: 'Por número de invitados',
    products: [
      product('Mesa de postres', 'Eventos', 0, [
        {
          name: 'Invitados',
          required: true,
          multiple: false,
          setsPrice: true,
          options: [{ name: '30 invitados', price: 2400 }, { name: '50 invitados', price: 3800 }, { name: '80 invitados', price: 5800 }],
        },
      ]),
    ],
  },
]

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('es-MX') === b.trim().toLocaleLowerCase('es-MX')

/** Una plantilla está marcada si la pastelería ya tiene alguno de sus productos. */
export function hasTemplate(template: ProductTemplate, products: Product[]): boolean {
  return template.products.some((t) => products.some((p) => sameName(p.name, t.name)))
}

/**
 * Qué hay que crear y qué borrar para que la pastelería quede con las plantillas marcadas.
 * Solo toca productos con el nombre de una plantilla; los que la dueña ya agregó por su cuenta
 * se quedan.
 */
export function templatePlan(selected: readonly string[], products: Product[]): { create: ProductInput[]; remove: Product[] } {
  const create: ProductInput[] = []
  const remove: Product[] = []
  for (const template of PRODUCT_TEMPLATES) {
    const on = selected.includes(template.key)
    for (const item of template.products) {
      const existing = products.find((p) => sameName(p.name, item.name))
      if (on && !existing) create.push(item)
      if (!on && existing) remove.push(existing)
    }
  }
  return { create, remove }
}

/** Aplica el plan, una llamada por producto. Si una falla, las anteriores ya quedaron hechas. */
export async function applyTemplates(selected: readonly string[], products: Product[]): Promise<void> {
  const { create, remove } = templatePlan(selected, products)
  for (const p of remove) await deleteProduct(p.id)
  for (const p of create) await createProduct(p)
}
