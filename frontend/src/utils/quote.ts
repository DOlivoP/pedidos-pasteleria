import type { DeliveryMethod, OrderItem } from '../types/order'
import type { DecorationLevel, FlavorOption, PriceList } from '../types/prices'

/*
  El cotizador: calcula el precio sugerido de un pedido con la lista de precios.
  Es una función pura (no lee ni guarda nada), así que se prueba sola y el
  backend puede repetir la misma regla en Java.
*/

export type QuoteLine = { label: string; amount: number }

export type Quote = {
  lines: QuoteLine[]
  total: number
}

export type QuoteInput = {
  items: OrderItem[]
  decoration: DecorationLevel
  extras: string[]
  delivery: DeliveryMethod
}

export const DECORATION_LABELS: Record<DecorationLevel, string> = {
  simple: 'Sencilla',
  medium: 'Media',
  elaborate: 'Elaborada',
}

/**
 * Busca un sabor o relleno por nombre, sin importar mayúsculas ni acentos.
 * El pedido guarda el nombre (no un id) para que siga leyéndose igual aunque
 * después cambie la lista. Un nombre que no está en la lista ("Otro") no cobra extra.
 */
export function findOption(options: FlavorOption[], name: string): FlavorOption | undefined {
  const key = normalize(name)
  return key ? options.find((o) => normalize(o.name) === key) : undefined
}

export function quoteOrder(input: QuoteInput, prices: PriceList): Quote {
  const lines: QuoteLine[] = []
  const add = (label: string, amount: number) => {
    if (amount > 0) lines.push({ label, amount: Math.round(amount) })
  }

  for (const item of input.items) {
    if (item.kind === 'cake') {
      const shape = item.shape === 'round' ? 'redondo' : 'de plancha'
      add(`Pastel ${shape} para ${item.people}`, item.people * prices.cakePerPerson[item.shape])
      const extraTiers = item.tiers.length - 1
      if (extraTiers > 0) add(extraTiers === 1 ? '1 piso extra' : `${extraTiers} pisos extra`, extraTiers * prices.extraTier)
      // Cada piso es una parte igual del pastel, así que su sabor cobra sobre esa parte de las personas.
      const share = item.people / item.tiers.length
      item.tiers.forEach((tier) => addFlavor(tier.flavor, tier.filling, share))
    } else {
      const unit = item.kind === 'cupcake' ? prices.cupcake : prices.individual
      add(item.kind === 'cupcake' ? `${item.quantity} cupcakes` : `${item.quantity} pasteles individuales`, item.quantity * unit)
      addFlavor(item.flavor, item.filling, item.quantity)
    }
  }

  add(`Decoración ${DECORATION_LABELS[input.decoration].toLocaleLowerCase('es-MX')}`, prices.decoration[input.decoration])
  for (const name of input.extras) {
    const extra = prices.extras.find((e) => normalize(e.name) === normalize(name))
    if (extra) add(extra.name, extra.price)
  }
  if (input.delivery.method === 'delivery') add('Envío a domicilio', prices.delivery)

  return { lines, total: lines.reduce((sum, line) => sum + line.amount, 0) }

  function addFlavor(flavor: string, filling: string, portions: number) {
    const f = findOption(prices.flavors, flavor)
    if (f) add(`Sabor: ${f.name}`, f.extraPerPortion * portions)
    const r = findOption(prices.fillings, filling)
    if (r) add(`Relleno: ${r.name}`, r.extraPerPortion * portions)
  }
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLocaleLowerCase('es-MX')
}
