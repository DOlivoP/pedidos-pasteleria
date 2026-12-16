import type { Order, OrderLine, Payment } from '../../types/order'
import type { Product } from '../../types/product'
import { addDays, startOfDay } from '../../utils/dates'
import { linesTotal } from '../../utils/lines'
import { buildLine } from './linePricing'
import { DEMO_USERS } from './users'

/*
  Pedidos de ejemplo, inventados, para el modo muestra. Se arman alrededor
  del día de hoy para que la app siempre se vea con trabajo.
*/

const NAMES = [
  'Mariana López', 'Héctor Salas', 'Fernanda Ruiz', 'Daniela Ortiz', 'Carlos Méndez',
  'Rosa Jiménez', 'Iván Castro', 'Karla Vega', 'Tomás Aguilar', 'Lupita Hernández',
  'Andrea Pineda', 'Miguel Ríos', 'Elena Mora', 'Paty Solís', 'Raúl Campos',
  'Sara Núñez', 'Víctor Lara', 'Regina Torres', 'Óscar Peña', 'Julia Rojas',
  'Mario Téllez', 'Nora Ibarra', 'Pablo Cruz', 'Lucía Marín', 'Marcela Díaz',
  'María Gil', 'Gabriela Soto', 'Fernando Ávila', 'Claudia Reyes', 'Jorge Navarro',
]

const DESIGNS = [
  'Flores rosas de azúcar y letrero "Felices 15, Regina".',
  'Sin decoración extra.',
  'Toppers con el número 30.',
  'Betún blanco con fresas naturales encima.',
  'Letrero "Feliz cumpleaños" en dorado.',
  'Temática de dinosaurios, en verde y café.',
  'Chorreado de chocolate y macarons rosas.',
]

const ADDRESSES = [
  'Col. Centro, calle Hidalgo #12',
  'Col. Jardines, calle Rosas #45',
  'Col. Las Palmas, andador Gaviotas #8',
  'Col. Bosques, calle Pino #3',
  'Col. Del Valle, calle Principal #120',
  'Col. Reforma, calle Morelos #27',
]

/** Números "al azar" pero siempre los mismos, para que el ejemplo sea estable. */
function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Los renglones salen de los productos guardados, así se pueden abrir y editar como cualquier
 * pedido. `deliveryFee` es el envío de la pastelería.
 */
export function createSampleOrders(products: Product[], deliveryFee: number, now: Date = new Date()): Order[] {
  const rand = seededRandom(20261002)
  const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)]
  const today = startOfDay(now)
  const orders: Order[] = []
  let nameIndex = 0

  /** Una opción por grupo obligatorio; de los opcionales, a veces. Los extras, de vez en cuando. */
  function pickOptions(product: Product): string[] {
    return product.groups.flatMap((group) => {
      if (group.multiple) return group.options.filter(() => rand() < 0.15).map((o) => o.id)
      return group.required || rand() < 0.8 ? [pick(group.options).id] : []
    })
  }

  function makeLine(): OrderLine {
    const id = `ejemplo-renglon-${++lineCount}`
    if (products.length === 0) return { id, productId: null, productName: 'Pastel', quantity: 1, unitPrice: 500, options: [] }
    // Más pasteles que cupcakes, como en una pastelería de verdad.
    const product = rand() < 0.65 ? products[0] : pick(products)
    // Los productos sin grupo que define el precio se venden por pieza: van por docenas.
    const quantity = product.groups.some((g) => g.setsPrice) ? 1 : pick([12, 12, 24, 36])
    return { id, ...buildLine(products, { productId: product.id, quantity, optionIds: pickOptions(product) }) }
  }

  let lineCount = 0

  function makeOrder(at: Date, status: Order['status'], paidInFull = false): Order {
    const line = makeLine()
    const delivery = rand() < 0.55 ? { method: 'delivery' as const, address: pick(ADDRESSES) } : { method: 'pickup' as const }
    // El precio acordado es el sugerido, redondeado a decenas como lo haría la pastelería.
    const price = Math.max(10, Math.round((linesTotal([line]) + (delivery.method === 'delivery' ? deliveryFee : 0)) / 10) * 10)
    const id = `ejemplo-${orders.length + 1}`
    const name = NAMES[nameIndex++ % NAMES.length]
    const createdBy = rand() < 0.5 ? DEMO_USERS[0] : DEMO_USERS[1]
    const createdAt = addDays(at, -(2 + Math.floor(rand() * 8)))
    const payRoll = rand()
    const payments: Payment[] = []
    if (paidInFull || payRoll < 0.45) {
      payments.push({ id: `${id}-pago-1`, amount: price, paidAt: createdAt, receivedBy: createdBy })
    } else if (payRoll < 0.8) {
      payments.push({ id: `${id}-pago-1`, amount: Math.round(price / 2 / 50) * 50, paidAt: createdAt, receivedBy: createdBy })
    }
    return {
      id,
      customer: {
        name,
        phone: `55 ${1000 + Math.floor(rand() * 9000)} ${1000 + Math.floor(rand() * 9000)}`, // 10 dígitos, como un celular de México
        channel: pick(['whatsapp', 'whatsapp', 'facebook', 'in-person'] as const),
      },
      lines: [line],
      design: pick(DESIGNS),
      deliveryAt: at,
      delivery,
      totalPrice: price,
      payments,
      photos: [],
      status,
      createdBy,
      createdAt,
      version: 0,
    }
  }

  // Hoy: 15 pedidos. Los de horas que ya pasaron se entregaron, menos el último, que va tarde.
  const todayHours = [9, 10, 11, 12, 13.5, 14, 15, 16, 16.5, 17, 17.5, 18, 18.5, 19, 20]
  const todayTimes = todayHours.map((h) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), Math.floor(h), (h % 1) * 60))
  const lastPast = todayTimes.filter((t) => t < now).length - 1
  todayTimes.forEach((at, i) => {
    const status = at < now && i !== lastPast ? 'delivered' : 'pending'
    orders.push(makeOrder(at, status, status === 'delivered' && rand() < 0.8))
  })

  // Los próximos 35 días, con más trabajo los fines de semana.
  for (let d = 1; d <= 35; d++) {
    const day = addDays(today, d)
    const weekend = day.getDay() === 0 || day.getDay() === 6
    const count = rand() < 0.2 ? 0 : weekend ? 5 + Math.floor(rand() * 8) : 1 + Math.floor(rand() * 5)
    const hours = [...new Set(Array.from({ length: count }, () => 9 + Math.floor(rand() * 22) / 2))].sort((a, b) => a - b)
    for (const h of hours) {
      orders.push(makeOrder(new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(h), (h % 1) * 60), 'pending'))
    }
  }

  // Las últimas dos semanas, ya entregadas.
  for (let d = -14; d <= -1; d++) {
    const day = addDays(today, d)
    const count = rand() < 0.3 ? 0 : 1 + Math.floor(rand() * 5)
    for (let i = 0; i < count; i++) {
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 10 + i * 2)
      orders.push(makeOrder(at, rand() < 0.08 ? 'cancelled' : 'delivered', true))
    }
  }

  return orders
}
