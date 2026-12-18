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

/** Clientes que compran de vez en cuando, armados con los nombres de arriba. Los de NAMES son los que repiten. */
const OCCASIONAL = [7, 11, 17, 23].flatMap((shift) =>
  NAMES.map((name, i) => `${name.split(' ')[0]} ${NAMES[(i + shift) % NAMES.length].split(' ')[1]}`),
)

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

  /** El mismo cliente siempre trae el mismo teléfono: así el Resumen puede contar a los que regresan. */
  function pickCustomer(): { name: string; phone: string } {
    const name = rand() < 0.35 ? pick(NAMES) : OCCASIONAL[nameIndex++ % OCCASIONAL.length]
    const digits = seededRandom([...name].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) | 0)
    const four = () => 1000 + Math.floor(digits() * 9000)
    return { name, phone: `55 ${four()} ${four()}` } // 10 dígitos, como un celular de México
  }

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
        ...pickCustomer(),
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
    orders.push(makeOrder(at, status, status === 'delivered'))
  })

  /** Las horas de entrega de un día, con más trabajo los fines de semana y algunos días libres. */
  function deliveryTimes(daysFromToday: number): Date[] {
    const day = addDays(today, daysFromToday)
    const weekend = day.getDay() === 0 || day.getDay() === 6
    const count = rand() < 0.2 ? 0 : weekend ? 5 + Math.floor(rand() * 8) : 1 + Math.floor(rand() * 5)
    const hours = [...new Set(Array.from({ length: count }, () => 9 + Math.floor(rand() * 22) / 2))].sort((a, b) => a - b)
    return hours.map((h) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(h), (h % 1) * 60))
  }

  for (let d = 1; d <= 35; d++) {
    for (const at of deliveryTimes(d)) orders.push(makeOrder(at, 'pending'))
  }

  // Los últimos 90 días, ya entregados, para que el Resumen compare un mes con el anterior.
  for (let d = -90; d <= -1; d++) {
    for (const at of deliveryTimes(d)) orders.push(makeOrder(at, rand() < 0.08 ? 'cancelled' : 'delivered', true))
  }

  return orders
}
