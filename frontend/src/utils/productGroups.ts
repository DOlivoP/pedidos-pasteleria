import type { Product } from '../types/product'

/** Los productos por categoría, en el orden en que aparece cada una. Los que no tienen van al final. */
export function byCategory(products: Product[]): [string, Product[]][] {
  const groups = new Map<string, Product[]>()
  for (const product of products) {
    const category = product.category || ''
    groups.set(category, [...(groups.get(category) ?? []), product])
  }
  const named = [...groups].filter(([category]) => category)
  const others = groups.get('')
  return others ? [...named, [named.length > 0 ? 'Otros' : 'Tus productos', others]] : named
}
