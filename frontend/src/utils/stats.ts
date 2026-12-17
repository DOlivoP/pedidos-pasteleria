import type { Channel, Order } from '../types/order'
import type { OrderRequest } from '../types/request'
import type {
  ChannelRow,
  CustomerCounts,
  CustomerRow,
  FavoriteOption,
  Favorites,
  ProductRow,
  RequestCounts,
  SeriesPoint,
  Stats,
  StatsPeriod,
  StatsTotals,
  TeamRow,
} from '../types/stats'
import { addDays, dateKey, parseDateKey, startOfDay, startOfWeek } from './dates'

/*
  Las cuentas del Resumen para el modo muestra. Son las mismas que hace StatsService en el
  backend, con las mismas reglas, para que la pantalla se vea igual con o sin servidor:
  - La venta cuenta por fecha de entrega y sin cancelados.
  - El dinero cobrado cuenta por fecha del pago, de cualquier pedido.
  - Los periodos van de la medianoche del primer día a la medianoche del día siguiente al último.
*/

export const TOP = 5

/** El orden de Channel.values() en el backend. */
const CHANNELS: Channel[] = ['whatsapp', 'facebook', 'in-person', 'link']

/** Del día first (incluido) al día end (sin incluir), a medianoche. */
export type Range = { first: Date; end: Date }

/** Los días del periodo que contiene a date. */
export function periodAround(period: StatsPeriod, date: Date): Range {
  const day = startOfDay(date)
  switch (period) {
    case 'day':
      return { first: day, end: addDays(day, 1) }
    case 'week': {
      const first = startOfWeek(day)
      return { first, end: addDays(first, 7) }
    }
    case 'month':
      return { first: new Date(day.getFullYear(), day.getMonth(), 1), end: new Date(day.getFullYear(), day.getMonth() + 1, 1) }
    case 'year':
      return { first: new Date(day.getFullYear(), 0, 1), end: new Date(day.getFullYear() + 1, 0, 1) }
  }
}

/** El periodo anterior del mismo tamaño: el mes antes de diciembre es noviembre completo. */
export function periodBefore(period: StatsPeriod, range: Range): Range {
  return periodAround(period, addDays(range.first, -1))
}

/** El siguiente: lo usan las flechas de la pantalla. */
export function periodAfter(period: StatsPeriod, range: Range): Range {
  return periodAround(period, range.end)
}

/* El periodo del Resumen vive en la dirección: #/resumen?periodo=mes&desde=2026-12-01. */
const PERIOD_PARAMS: Record<StatsPeriod, string> = { day: 'dia', week: 'semana', month: 'mes', year: 'anio' }

/** La ruta del Resumen para el periodo que contiene a date. */
export function statsPath(period: StatsPeriod, date: Date): string {
  return `/resumen?periodo=${PERIOD_PARAMS[period]}&desde=${dateKey(periodAround(period, date).first)}`
}

/**
 * Lee el periodo de la dirección. Sin parámetros, o con unos que no sirven, es esta semana. Una
 * fecha futura cuenta como hoy: el Resumen no muestra periodos que no han empezado.
 */
export function readStatsParams(periodo: string | undefined, desde: string | undefined, today: Date): { period: StatsPeriod; day: Date } {
  const period = (Object.keys(PERIOD_PARAMS) as StatsPeriod[]).find((p) => PERIOD_PARAMS[p] === periodo) ?? 'week'
  const day = (desde && parseDateKey(desde)) || today
  return { period, day: day > today ? today : day }
}

function inRange(date: Date, range: Range): boolean {
  return date >= range.first && date < range.end
}

/**
 * Cuánto cambió el monto contra el anterior. Redondea la mitad hacia afuera, como
 * RoundingMode.HALF_UP en Java: -2.5 queda en -3 (Math.round daría -2).
 */
export function changePercent(now: number, before: number): number | null {
  if (before === 0) return null
  const percent = ((now - before) * 100) / before
  return Math.sign(percent) * Math.round(Math.abs(percent))
}

function totals(now: { count: number; amount: number }, before: { count: number; amount: number }): StatsTotals {
  return {
    count: now.count,
    amount: now.amount,
    previousCount: before.count,
    previousAmount: before.amount,
    changePercent: changePercent(now.amount, before.amount),
  }
}

function sales(orders: Order[], range: Range) {
  const found = orders.filter((o) => o.status !== 'cancelled' && inRange(o.deliveryAt, range))
  return { count: found.length, amount: sum(found.map((o) => o.totalPrice)) }
}

function payments(orders: Order[], range: Range) {
  return orders.flatMap((o) => o.payments).filter((p) => inRange(p.paidAt, range))
}

function collected(orders: Order[], range: Range) {
  const found = payments(orders, range)
  return { count: found.length, amount: sum(found.map((p) => p.amount)) }
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

/** Compara textos como String.compareTo de Java, letra por letra, para empatar en el mismo orden. */
function byText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function topProducts(sold: Order[]): ProductRow[] {
  const rows = new Map<string, ProductRow>()
  for (const line of sold.flatMap((o) => o.lines)) {
    const row = rows.get(line.productName) ?? { name: line.productName, pieces: 0, amount: 0 }
    row.pieces += line.quantity
    // Los renglones de antes de los productos no tienen precio: suman piezas pero no dinero.
    row.amount += (line.unitPrice ?? 0) * line.quantity
    rows.set(line.productName, row)
  }
  return [...rows.values()].sort((a, b) => b.pieces - a.pieces || byText(a.name, b.name)).slice(0, TOP)
}

function channels(sold: Order[]): ChannelRow[] {
  return CHANNELS.map((channel) => {
    const found = sold.filter((o) => o.customer.channel === channel)
    return { channel, orders: found.length, amount: sum(found.map((o) => o.totalPrice)) }
  })
}

function topCustomers(sold: Order[]): CustomerRow[] {
  const rows = new Map<string, CustomerRow>()
  for (const order of sold) {
    const { name, phone } = order.customer
    // Mismo nombre y mismo teléfono: la misma persona, como el GROUP BY del backend.
    const key = `${name}\n${phone}`
    const row = rows.get(key) ?? { name, phone, orders: 0, amount: 0 }
    row.orders += 1
    row.amount += order.totalPrice
    rows.set(key, row)
  }
  return [...rows.values()].sort((a, b) => b.amount - a.amount || byText(a.name, b.name)).slice(0, TOP)
}

/** Lo que anotó y lo que cobró cada quien. Puede cobrar pedidos que anotó alguien más. */
function team(sold: Order[], received: ReturnType<typeof payments>): TeamRow[] {
  const rows = new Map<string, TeamRow>()
  const rowOf = (user: { id: string; name: string }) => {
    const row = rows.get(user.id) ?? { name: user.name, ordersCreated: 0, amountCreated: 0, paymentsReceived: 0, amountReceived: 0 }
    rows.set(user.id, row)
    return row
  }
  for (const order of sold) {
    const row = rowOf(order.createdBy)
    row.ordersCreated += 1
    row.amountCreated += order.totalPrice
  }
  for (const payment of received) {
    const row = rowOf(payment.receivedBy)
    row.paymentsReceived += 1
    row.amountReceived += payment.amount
  }
  return [...rows.values()].sort((a, b) => byText(a.name, b.name))
}

/**
 * Las barras de la gráfica, como el GROUP BY por día o por mes del backend. Se recorre el periodo
 * completo para que los días sin ventas también tengan su barra, en cero.
 */
function series(sold: Order[], period: StatsPeriod, range: Range): SeriesPoint[] {
  if (period === 'day') return []
  const next = (date: Date) => (period === 'year' ? new Date(date.getFullYear(), date.getMonth() + 1, 1) : addDays(date, 1))
  const points: SeriesPoint[] = []
  for (let date = range.first; date < range.end; date = next(date)) {
    const found = sold.filter((o) => inRange(o.deliveryAt, { first: date, end: next(date) }))
    points.push({ date, orders: found.length, amount: sum(found.map((o) => o.totalPrice)) })
  }
  return points
}

/**
 * El producto que aparece en más pedidos, como mostOrderedProduct() del backend. Un pedido cuenta
 * una vez aunque traiga el producto en dos renglones. Si empatan, gana el de más piezas.
 */
function mostOrderedProduct(sold: Order[]): ProductRow | undefined {
  const rows = new Map<string, ProductRow & { orders: Set<string> }>()
  for (const order of sold) {
    for (const line of order.lines) {
      const row = rows.get(line.productName) ?? { name: line.productName, pieces: 0, amount: 0, orders: new Set<string>() }
      row.pieces += line.quantity
      row.amount += (line.unitPrice ?? 0) * line.quantity
      row.orders.add(order.id)
      rows.set(line.productName, row)
    }
  }
  const [top] = [...rows.values()].sort((a, b) => b.orders.size - a.orders.size || b.pieces - a.pieces || byText(a.name, b.name))
  return top && { name: top.name, pieces: top.pieces, amount: top.amount }
}

/**
 * Lo favorito del producto con más pedidos, como optionChoices() del backend: por grupo, la
 * opción con más piezas. Los grupos van por su posición promedio en los renglones.
 */
function favorites(sold: Order[]): Favorites | null {
  const top = mostOrderedProduct(sold)
  if (!top) return null
  const choices = new Map<string, { group: string; option: string; pieces: number }>()
  const positions = new Map<string, { sum: number; times: number }>()
  for (const line of sold.flatMap((o) => o.lines).filter((l) => l.productName === top.name)) {
    line.options.forEach((option, position) => {
      const key = `${option.group}\n${option.name}`
      const choice = choices.get(key) ?? { group: option.group, option: option.name, pieces: 0 }
      choice.pieces += line.quantity
      choices.set(key, choice)
      const group = positions.get(option.group) ?? { sum: 0, times: 0 }
      group.sum += position
      group.times += 1
      positions.set(option.group, group)
    })
  }
  // La favorita de cada grupo: la primera que aparece al ir de más a menos piezas.
  const favoriteOfGroup = new Map<string, FavoriteOption>()
  for (const c of [...choices.values()].sort((a, b) => b.pieces - a.pieces || byText(a.option, b.option))) {
    if (!favoriteOfGroup.has(c.group)) {
      favoriteOfGroup.set(c.group, { group: c.group, option: c.option, pieces: c.pieces, percent: Math.round((c.pieces * 100) / top.pieces) })
    }
  }
  const average = (group: string) => positions.get(group)!.sum / positions.get(group)!.times
  const options = [...favoriteOfGroup.values()].sort((a, b) => average(a.group) - average(b.group) || byText(a.group, b.group))
  return { productName: top.name, pieces: top.pieces, options }
}

/** Las solicitudes del link que llegaron en el periodo, por la fecha en que llegaron. */
function requestCounts(requests: OrderRequest[], range: Range): RequestCounts {
  const found = requests.filter((r) => inRange(r.createdAt, range))
  const count = (status: OrderRequest['status']) => found.filter((r) => r.status === status).length
  return { received: found.length, accepted: count('accepted'), rejected: count('rejected'), pending: count('new') }
}

/** Quién compró en el periodo y quién ya había comprado antes, como customers() del backend. */
function customerCounts(orders: Order[], sold: Order[], range: Range): CustomerCounts {
  const key = (o: Order) => `${o.customer.name}\n${o.customer.phone}`
  const buyers = new Set(sold.map(key))
  const before = new Set(orders.filter((o) => o.status !== 'cancelled' && o.deliveryAt < range.first).map(key))
  const repeaters = [...buyers].filter((k) => before.has(k)).length
  return { buyers: buyers.size, newCustomers: buyers.size - repeaters, repeaters }
}

/** El Resumen del periodo que contiene a date, calculado con los pedidos que hay en el navegador. */
export function computeStats(orders: Order[], period: StatsPeriod, date: Date, requests: OrderRequest[] = []): Stats {
  const range = periodAround(period, date)
  const previous = periodBefore(period, range)
  const sold = orders.filter((o) => o.status !== 'cancelled' && inRange(o.deliveryAt, range))
  return {
    period,
    from: range.first,
    to: addDays(range.end, -1),
    sales: totals(sales(orders, range), sales(orders, previous)),
    collected: totals(collected(orders, range), collected(orders, previous)),
    series: series(sold, period, range),
    topProducts: topProducts(sold),
    channels: channels(sold),
    topCustomers: topCustomers(sold),
    team: team(sold, payments(orders, range)),
    favorites: favorites(sold),
    requests: requestCounts(requests, range),
    customers: customerCounts(orders, sold, range),
  }
}
