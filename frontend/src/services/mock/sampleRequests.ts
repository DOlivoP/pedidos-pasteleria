import type { Product } from '../../types/product'
import type { OrderRequest, RequestLine } from '../../types/request'
import { addDays, startOfDay } from '../../utils/dates'
import { linesTotal } from '../../utils/lines'
import { buildLine } from './linePricing'
import { DEMO_USERS } from './users'

/**
 * Un renglón a partir de nombres, como lo habría escogido un cliente. Si la pastelería ya cambió
 * sus productos, usa el primero y las opciones que todavía existan.
 */
function lineFrom(products: Product[], productName: string, quantity: number, optionNames: string[]): RequestLine {
  const product = products.find((p) => p.name === productName) ?? products[0]
  if (!product) return { productId: null, productName, quantity, unitPrice: null, options: [] }
  const optionIds = product.groups.flatMap((group) => {
    const named = group.options.filter((o) => optionNames.includes(o.name))
    // Un grupo obligatorio sin opción conocida toma la primera, para que el renglón sea válido.
    const chosen = named.length > 0 ? named : group.required ? [group.options[0]] : []
    return (group.multiple ? chosen : chosen.slice(0, 1)).map((o) => o.id)
  })
  return buildLine(products, { productId: product.id, quantity, optionIds })
}

/** Solicitudes de ejemplo, inventadas, como si las hubieran mandado clientes desde el link. */
export function createSampleRequests(products: Product[], deliveryFee: number, now: Date = new Date()): OrderRequest[] {
  const today = startOfDay(now)
  const at = (days: number, hour: number) => {
    const d = addDays(today, days)
    d.setHours(hour, 0, 0, 0)
    return d
  }
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000)

  const drafts: Omit<OrderRequest, 'estimatedPrice'>[] = [
    {
      id: 'solicitud-1',
      customer: { name: 'Valeria Fuentes', phone: '55 2345 6789' },
      lines: [lineFrom(products, 'Pastel redondo', 1, ['30 personas', 'Red velvet', 'Queso crema', 'Topper', 'Velas'])],
      design: 'Para los 30 de mi hermana, en tonos lila. El topper que diga "Fer 30".',
      deliveryAt: at(3, 17),
      delivery: { method: 'pickup' },
      status: 'new',
      createdAt: hoursAgo(1),
    },
    {
      id: 'solicitud-2',
      customer: { name: 'Ernesto Galindo', phone: '55 8765 4321' },
      lines: [lineFrom(products, 'Cupcakes', 24, ['Chocolate', 'Nutella'])],
      design: 'Para una junta en la oficina, sin letreros.',
      deliveryAt: at(2, 9),
      delivery: { method: 'delivery', address: 'Col. Industrial, calle Fresno #210' },
      status: 'new',
      createdAt: hoursAgo(5),
    },
    {
      id: 'solicitud-3',
      customer: { name: 'Silvia Robles', phone: '55 3456 7812' },
      lines: [
        lineFrom(products, 'Pastel redondo', 1, ['50 personas', 'Tres leches', 'Durazno', 'Flores naturales']),
        lineFrom(products, 'Cupcakes', 12, ['Vainilla', 'Fresa']),
      ],
      design: 'Boda civil, blanco con flores naturales en cascada.',
      deliveryAt: at(10, 13),
      delivery: { method: 'delivery', address: 'Salón Los Arcos, Av. Juárez #45' },
      status: 'new',
      createdAt: hoursAgo(20),
    },
    {
      id: 'solicitud-4',
      customer: { name: 'Bruno Esquivel', phone: '55 4567 1290' },
      lines: [lineFrom(products, 'Cupcakes', 6, ['Zanahoria', 'Nuez'])],
      design: '',
      deliveryAt: at(1, 12),
      delivery: { method: 'pickup' },
      status: 'rejected',
      createdAt: hoursAgo(30),
      reviewedBy: DEMO_USERS[0],
      reviewedAt: hoursAgo(26),
    },
    {
      id: 'solicitud-5',
      customer: { name: 'Lorena Padilla', phone: '55 6789 2345' },
      lines: [lineFrom(products, 'Pastel de plancha', 1, ['40 personas', 'Vainilla', 'Fresa', 'Velas'])],
      design: 'Bautizo, en blanco y azul cielo.',
      deliveryAt: at(6, 14),
      delivery: { method: 'pickup' },
      status: 'accepted',
      createdAt: hoursAgo(44),
      reviewedBy: DEMO_USERS[0],
      reviewedAt: hoursAgo(42),
    },
  ]

  return drafts.map((r) => ({ ...r, estimatedPrice: linesTotal(r.lines) + (r.delivery.method === 'delivery' ? deliveryFee : 0) }))
}
