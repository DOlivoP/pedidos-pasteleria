import { describe, expect, it } from 'vitest'
import type { Channel, LineOption, Order } from '../types/order'
import type { OrderRequest, RequestStatus } from '../types/request'
import type { User } from '../types/user'
import { changePercent, computeStats, periodAfter, periodAround, periodBefore, readStatsParams, statsPath } from './stats'
import { dateKey } from './dates'

/*
  Los mismos pedidos que StatsApiIntegrationTest en el backend, en la hora de este navegador.
  Si las dos pruebas dan los mismos números, la pantalla se ve igual con o sin servidor.
  La semana es la del martes 15 de diciembre de 2026: del lunes 14 al domingo 20.
*/

const ana: User = { id: 'ana', name: 'Ana' }
const luis: User = { id: 'luis', name: 'Luis' }

let next = 0

function order(by: User, customer: string, channel: Channel, deliveryAt: Date, total: number, product: string, quantity: number, unitPrice: number): Order {
  next += 1
  return {
    id: `p${next}`,
    customer: { name: customer, phone: '55 1234 5678', channel },
    lines: [{ id: `l${next}`, productId: null, productName: product, quantity, unitPrice, options: [] }],
    design: '',
    deliveryAt,
    delivery: { method: 'pickup' },
    totalPrice: total,
    payments: [],
    photos: [],
    status: 'pending',
    createdBy: by,
    createdAt: new Date(2026, 11, 1),
    version: 0,
  }
}

function pay(o: Order, amount: number, paidAt: Date, by: User): Order {
  o.payments.push({ id: `${o.id}-${o.payments.length}`, amount, paidAt, receivedBy: by })
  return o
}

function sampleOrders(): Order[] {
  // Martes 15 al mediodía. Ana lo anotó; dejaron $300 la semana anterior y Luis cobró el resto.
  const cake = order(ana, 'Mariana Prueba', 'whatsapp', new Date(2026, 11, 15, 12), 980, 'Pastel redondo', 1, 980)
  pay(cake, 300, new Date(2026, 11, 10, 12), ana)
  pay(cake, 680, new Date(2026, 11, 15, 12), luis)

  // Domingo 20 a las 23:30: todavía es esta semana. Luis recibió $100 el lunes 14 a las 00:30.
  const cupcakes = pay(order(luis, 'Ernesto Prueba', 'link', new Date(2026, 11, 20, 23, 30), 360, 'Cupcakes', 12, 30), 100, new Date(2026, 11, 14, 0, 30), luis)

  // Cancelado: no es venta, pero los $200 que dejaron sí entraron.
  const cancelled = pay(order(ana, 'Silvia Prueba', 'facebook', new Date(2026, 11, 16, 12), 500, 'Pastel de plancha', 1, 500), 200, new Date(2026, 11, 16, 12), ana)
  cancelled.status = 'cancelled'

  return [
    cake,
    cupcakes,
    cancelled,
    // Lunes 21 a la 1 de la mañana: ya es la semana siguiente.
    order(ana, 'Bruno Prueba', 'in-person', new Date(2026, 11, 21, 1), 700, 'Pastel redondo', 1, 700),
    // La semana anterior: el punto de comparación.
    order(ana, 'Valeria Prueba', 'whatsapp', new Date(2026, 11, 9, 12), 1000, 'Pastel redondo', 1, 1000),
  ]
}

const tuesday = new Date(2026, 11, 15, 9)

describe('periodos', () => {
  it('la semana va de lunes a domingo, también si el día es domingo', () => {
    const week = periodAround('week', tuesday)
    expect(dateKey(week.first)).toBe('2026-12-14')
    expect(dateKey(week.end)).toBe('2026-12-21')
    expect(dateKey(periodAround('week', new Date(2026, 11, 20)).first)).toBe('2026-12-14')
  })

  it('el mes, el año y el periodo anterior y siguiente', () => {
    expect(dateKey(periodAround('month', tuesday).first)).toBe('2026-12-01')
    expect(dateKey(periodAround('year', tuesday).end)).toBe('2027-01-01')
    expect(dateKey(periodBefore('month', periodAround('month', tuesday)).first)).toBe('2026-11-01')
    expect(dateKey(periodAfter('day', periodAround('day', tuesday)).first)).toBe('2026-12-16')
  })

  it('el cambio se redondea como HALF_UP de Java', () => {
    expect(changePercent(1340, 1000)).toBe(34)
    expect(changePercent(500, 1000)).toBe(-50)
    expect(changePercent(980, 300)).toBe(227)
    expect(changePercent(975, 1000)).toBe(-3)
    expect(changePercent(500, 0)).toBeNull()
  })
})

describe('computeStats', () => {
  it('suma la venta y lo cobrado de la semana contra la anterior', () => {
    const stats = computeStats(sampleOrders(), 'week', tuesday)
    expect(dateKey(stats.from)).toBe('2026-12-14')
    expect(dateKey(stats.to)).toBe('2026-12-20')
    expect(stats.sales).toEqual({ count: 2, amount: 1340, previousCount: 1, previousAmount: 1000, changePercent: 34 })
    expect(stats.collected).toEqual({ count: 3, amount: 980, previousCount: 1, previousAmount: 300, changePercent: 227 })
  })

  it('agrupa por producto, canal, cliente y persona', () => {
    const stats = computeStats(sampleOrders(), 'week', tuesday)
    expect(stats.topProducts).toEqual([
      { name: 'Cupcakes', pieces: 12, amount: 360 },
      { name: 'Pastel redondo', pieces: 1, amount: 980 },
    ])
    expect(stats.channels).toEqual([
      { channel: 'whatsapp', orders: 1, amount: 980 },
      { channel: 'facebook', orders: 0, amount: 0 },
      { channel: 'in-person', orders: 0, amount: 0 },
      { channel: 'link', orders: 1, amount: 360 },
    ])
    expect(stats.topCustomers.map((c) => c.name)).toEqual(['Mariana Prueba', 'Ernesto Prueba'])
    expect(stats.team).toEqual([
      { name: 'Ana', ordersCreated: 1, amountCreated: 980, paymentsReceived: 1, amountReceived: 200 },
      { name: 'Luis', ordersCreated: 1, amountCreated: 360, paymentsReceived: 2, amountReceived: 780 },
    ])
  })

  it('el mes junta las dos semanas y sin ventas antes no hay porcentaje', () => {
    const stats = computeStats(sampleOrders(), 'month', tuesday)
    expect(stats.sales).toMatchObject({ count: 4, amount: 3040, previousAmount: 0, changePercent: null })
  })

  it('un periodo sin pedidos regresa ceros y los cuatro canales', () => {
    const stats = computeStats(sampleOrders(), 'day', new Date(2027, 2, 1))
    expect(stats.sales.count).toBe(0)
    expect(stats.topProducts).toEqual([])
    expect(stats.channels).toHaveLength(4)
    expect(stats.team).toEqual([])
    // Un solo día no lleva gráfica.
    expect(stats.series).toEqual([])
  })

  it('la gráfica de la semana tiene los siete días', () => {
    const { series } = computeStats(sampleOrders(), 'week', tuesday)
    expect(series.map((p) => dateKey(p.date))).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'])
    // El martes el pastel; el miércoles solo el cancelado; el domingo a las 23:30 los cupcakes.
    expect(series.map((p) => p.amount)).toEqual([0, 980, 0, 0, 0, 0, 360])
    expect(series[1].orders).toBe(1)
  })

  it('la gráfica del año va mes por mes y suma la venta', () => {
    const { series, sales } = computeStats(sampleOrders(), 'year', tuesday)
    expect(series).toHaveLength(12)
    expect(dateKey(series[0].date)).toBe('2026-01-01')
    expect(series[11]).toEqual({ date: new Date(2026, 11, 1), orders: 4, amount: 3040 })
    expect(series.reduce((total, p) => total + p.amount, 0)).toBe(sales.amount)
  })

  it('lo favorito es la opción más pedida de cada grupo del producto que más se vende', () => {
    const opt = (group: string, name: string): LineOption => ({ optionId: `${group}-${name}`, group, name, price: 0 })
    const withOptions = (o: Order, options: LineOption[]) => {
      o.lines[0].options = options
      return o
    }
    const cancelled = withOptions(order(ana, 'Lucía Prueba', 'whatsapp', new Date(2026, 11, 18, 12), 3000, 'Cupcakes', 100, 30), [opt('Sabor', 'Vainilla')])
    cancelled.status = 'cancelled'
    const orders = [
      ...sampleOrders(),
      withOptions(order(ana, 'Karla Prueba', 'whatsapp', new Date(2026, 11, 17, 12), 720, 'Cupcakes', 24, 30), [opt('Sabor', 'Chocolate')]),
      withOptions(order(ana, 'Óscar Prueba', 'whatsapp', new Date(2026, 11, 18, 12), 180, 'Cupcakes', 6, 30), [opt('Sabor', 'Vainilla'), opt('Betún', 'Queso crema')]),
      cancelled,
    ]
    const { favorites } = computeStats(orders, 'week', tuesday)
    // 24 de 42 piezas, y 6 de 42 con betún. Los 100 cancelados no cuentan.
    expect(favorites).toEqual({
      productName: 'Cupcakes',
      pieces: 42,
      options: [
        { group: 'Sabor', option: 'Chocolate', pieces: 24, percent: 57 },
        { group: 'Betún', option: 'Queso crema', pieces: 6, percent: 14 },
      ],
    })
  })


  it('lo favorito es del producto con más pedidos aunque otro tenga más piezas', () => {
    // Pastel redondo queda con dos pedidos y dos piezas; Cupcakes, con un pedido de 12.
    const cake = order(ana, 'Karla Prueba', 'whatsapp', new Date(2026, 11, 17, 12), 900, 'Pastel redondo', 1, 900)
    cake.lines[0].options = [{ optionId: 'sabor-chocolate', group: 'Sabor', name: 'Chocolate', price: 0 }]
    const stats = computeStats([...sampleOrders(), cake], 'week', tuesday)
    expect(stats.topProducts[0].name).toBe('Cupcakes')
    expect(stats.favorites).toEqual({
      productName: 'Pastel redondo',
      pieces: 2,
      options: [{ group: 'Sabor', option: 'Chocolate', pieces: 1, percent: 50 }],
    })
  })

  it('los grupos van en su orden aunque un pedido se salte uno', () => {
    const opt = (group: string, name: string): LineOption => ({ optionId: `${group}-${name}`, group, name, price: 0 })
    const cake = (customer: string, options: LineOption[]) => {
      const o = order(ana, customer, 'whatsapp', new Date(2026, 11, 17, 12), 900, 'Pastel redondo', 1, 900)
      o.lines[0].options = options
      return o
    }
    const orders = [
      ...sampleOrders(),
      cake('Karla Prueba', [opt('Tamaño', '20 personas'), opt('Sabor', 'Chocolate'), opt('Extras', 'Velas')]),
      cake('Óscar Prueba', [opt('Tamaño', '20 personas'), opt('Sabor', 'Chocolate'), opt('Extras', 'Velas')]),
      // Sin sabor: su topper queda en la posición 1, la del sabor en los otros.
      cake('Lucía Prueba', [opt('Tamaño', '30 personas'), opt('Extras', 'Topper')]),
    ]
    const { favorites } = computeStats(orders, 'week', tuesday)
    expect(favorites?.options.map((o) => `${o.group}: ${o.option} ${o.percent}`)).toEqual([
      'Tamaño: 20 personas 50',
      'Sabor: Chocolate 50',
      'Extras: Velas 50',
    ])
  })
  it('sin ventas no hay favoritos ni clientes', () => {
    const stats = computeStats(sampleOrders(), 'day', new Date(2027, 2, 1))
    expect(stats.favorites).toBeNull()
    expect(stats.customers).toEqual({ buyers: 0, newCustomers: 0, repeaters: 0 })
  })

  it('cuenta las solicitudes del link que llegaron en el periodo', () => {
    const request = (status: RequestStatus, createdAt: Date) => ({ id: `s${createdAt.getTime()}`, status, createdAt }) as OrderRequest
    const requests = [
      request('accepted', new Date(2026, 11, 14, 12)),
      request('rejected', new Date(2026, 11, 16, 12)),
      request('new', new Date(2026, 11, 20, 12)),
      // Llegó la semana anterior: no cuenta.
      request('accepted', new Date(2026, 11, 10, 12)),
    ]
    expect(computeStats(sampleOrders(), 'week', tuesday, requests).requests).toEqual({ received: 3, accepted: 1, rejected: 1, pending: 1 })
  })

  it('separa los clientes nuevos de los que ya habían comprado', () => {
    const before = order(ana, 'Mariana Prueba', 'whatsapp', new Date(2026, 10, 20, 12), 600, 'Pastel redondo', 1, 600)
    // El pedido anterior de Ernesto se canceló: para la cuenta, es nuevo.
    const cancelled = order(ana, 'Ernesto Prueba', 'link', new Date(2026, 10, 1, 12), 300, 'Cupcakes', 10, 30)
    cancelled.status = 'cancelled'
    const { customers } = computeStats([...sampleOrders(), before, cancelled], 'week', tuesday)
    expect(customers).toEqual({ buyers: 2, newCustomers: 1, repeaters: 1 })
  })
})

describe('periodo del Resumen en la dirección', () => {
  const today = new Date(2026, 11, 16, 10, 30)

  it('escribe el periodo con su primer día', () => {
    expect(statsPath('week', today)).toBe('/resumen?periodo=semana&desde=2026-12-14')
    expect(statsPath('month', today)).toBe('/resumen?periodo=mes&desde=2026-12-01')
    expect(statsPath('year', today)).toBe('/resumen?periodo=anio&desde=2026-01-01')
    expect(statsPath('day', today)).toBe('/resumen?periodo=dia&desde=2026-12-16')
  })

  it('lee lo que escribe', () => {
    const { period, day } = readStatsParams('mes', '2026-03-01', today)
    expect(period).toBe('month')
    expect(statsPath(period, day)).toBe('/resumen?periodo=mes&desde=2026-03-01')
  })

  it('sin parámetros, o con unos que no sirven, es esta semana', () => {
    expect(readStatsParams(undefined, undefined, today)).toEqual({ period: 'week', day: today })
    expect(readStatsParams('quincena', 'ayer', today)).toEqual({ period: 'week', day: today })
  })

  it('una fecha futura cuenta como hoy', () => {
    expect(readStatsParams('mes', '2027-05-01', today)).toEqual({ period: 'month', day: today })
  })
})
