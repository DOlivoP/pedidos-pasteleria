import type { OptionGroup, Product, ProductOption } from '../types/product'
import { formatPrice } from './payments'

/*
  La regla de precios de un renglón, la misma que LinePricing en la API.
  El precio de una pieza es el de la opción escogida del grupo que define el precio
  (como el tamaño) o, si no hay ese grupo, el precio base. A eso se suman las opciones
  de los demás grupos.
*/

export type ChosenOption = { group: OptionGroup; option: ProductOption }

export type Choice = {
  /** Las opciones escogidas, en el orden de los grupos. */
  chosen: ChosenOption[]
  unitPrice: number
  /** Los grupos obligatorios sin escoger. */
  missing: OptionGroup[]
  /** Los grupos de una sola opción donde se escogió más de una. */
  tooMany: OptionGroup[]
  /** Ids que no son de ninguna opción del producto (la pantalla estaba vieja). */
  unknownIds: string[]
}

export function choose(product: Product, optionIds: readonly string[]): Choice {
  const wanted = new Set(optionIds)
  const chosen: ChosenOption[] = []
  const missing: OptionGroup[] = []
  const tooMany: OptionGroup[] = []
  let unit = product.basePrice
  let added = 0
  for (const group of product.groups) {
    const picked = group.options.filter((option) => wanted.has(option.id))
    if (!group.multiple && picked.length > 1) tooMany.push(group)
    if (group.required && picked.length === 0) missing.push(group)
    for (const option of picked) {
      chosen.push({ group, option })
      if (group.setsPrice) unit = option.price
      else added += option.price
    }
  }
  const known = new Set(chosen.map((c) => c.option.id))
  return { chosen, unitPrice: unit + added, missing, tooMany, unknownIds: [...wanted].filter((id) => !known.has(id)) }
}

/** El grupo que define el precio, si hay. */
export function priceGroup(product: Pick<Product, 'groups'>): OptionGroup | undefined {
  return product.groups.find((group) => group.setsPrice)
}

/**
 * El precio de la lista: "$260" si es fijo, "Desde $450" si cambia con el tamaño o las opciones.
 * El mínimo es la opción más barata del grupo que define el precio, o el precio base.
 */
export function priceLabel(product: Product): string {
  const setter = priceGroup(product)
  const prices = setter ? setter.options.map((o) => o.price) : [product.basePrice]
  const min = Math.min(...prices)
  const varies = new Set(prices).size > 1 || product.groups.some((g) => !g.setsPrice && g.options.some((o) => o.price > 0))
  return varies ? `Desde ${formatPrice(min)}` : formatPrice(min)
}

/** Cómo se explica un grupo en una línea: "Obligatorio · elige 1 · define el precio". */
export function groupRule(group: Pick<OptionGroup, 'required' | 'multiple' | 'setsPrice'>): string {
  return [group.required ? 'Obligatorio' : 'Opcional', group.multiple ? 'elige varias' : 'elige 1', group.setsPrice ? 'define el precio' : ''].filter(Boolean).join(' · ')
}

/** Las opciones en una línea: "Chico $450 · Mediano $680" o "Cajeta · Nutella +$60". */
export function optionsSummary(group: OptionGroup): string {
  return group.options
    .map((o) => (group.setsPrice ? `${o.name} ${formatPrice(o.price)}` : o.price > 0 ? `${o.name} +${formatPrice(o.price)}` : o.name))
    .join(' · ')
}

/**
 * El precio de un modelo del catálogo. Si el modelo deja sin escoger el grupo que define
 * el precio (el cliente elige el tamaño), es "Desde" con la opción más barata.
 */
export function modelPriceLabel(product: Product, optionIds: readonly string[]): string {
  const choice = choose(product, optionIds)
  const setter = priceGroup(product)
  if (setter && !choice.chosen.some((c) => c.group.id === setter.id)) {
    const cheapest = Math.min(...setter.options.map((o) => o.price))
    return `Desde ${formatPrice(choice.unitPrice - product.basePrice + cheapest)}`
  }
  return formatPrice(choice.unitPrice)
}
