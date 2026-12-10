import type { OrderRequest } from '../../types/request'
import { addDays, startOfDay } from '../../utils/dates'
import { quoteOrder } from '../../utils/quote'
import { DEMO_USERS } from './users'
import { createDefaultPriceList } from './priceList'

/** Solicitudes de ejemplo, inventadas, como si las hubieran mandado clientes desde el link. */
export function createSampleRequests(now: Date = new Date()): OrderRequest[] {
  const today = startOfDay(now)
  const prices = createDefaultPriceList()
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
      items: [{ kind: 'cake', people: 30, shape: 'round', tiers: [{ flavor: 'Red velvet', filling: 'Queso crema' }] }],
      decoration: 'medium',
      extras: ['Topper', 'Velas'],
      design: 'Para los 30 de mi hermana, en tonos lila. El topper que diga "Fer 30".',
      deliveryAt: at(3, 17),
      delivery: { method: 'pickup' },
      status: 'new',
      createdAt: hoursAgo(1),
    },
    {
      id: 'solicitud-2',
      customer: { name: 'Ernesto Galindo', phone: '55 8765 4321' },
      items: [{ kind: 'cupcake', quantity: 24, flavor: 'Chocolate', filling: 'Nutella' }],
      decoration: 'simple',
      extras: [],
      design: 'Para una junta en la oficina, sin letreros.',
      deliveryAt: at(2, 9),
      delivery: { method: 'delivery', address: 'Col. Industrial, calle Fresno #210' },
      status: 'new',
      createdAt: hoursAgo(5),
    },
    {
      id: 'solicitud-3',
      customer: { name: 'Silvia Robles', phone: '55 3456 7812' },
      items: [
        {
          kind: 'cake',
          people: 60,
          shape: 'round',
          tiers: [
            { flavor: 'Tres leches', filling: 'Durazno' },
            { flavor: 'Vainilla', filling: 'Fresa' },
          ],
        },
      ],
      decoration: 'elaborate',
      extras: ['Flores naturales'],
      design: 'Boda civil, blanco con flores naturales en cascada.',
      deliveryAt: at(10, 13),
      delivery: { method: 'delivery', address: 'Salón Los Arcos, Av. Juárez #45' },
      status: 'new',
      createdAt: hoursAgo(20),
    },
    {
      id: 'solicitud-4',
      customer: { name: 'Bruno Esquivel', phone: '55 4567 1290' },
      items: [{ kind: 'individual', quantity: 4, flavor: 'Zanahoria', filling: 'Nuez' }],
      decoration: 'simple',
      extras: [],
      design: '',
      deliveryAt: at(1, 12),
      delivery: { method: 'pickup' },
      status: 'rejected',
      createdAt: hoursAgo(30),
      reviewedBy: DEMO_USERS[0],
      reviewedAt: hoursAgo(26),
    },
  ]

  return drafts.map((r) => ({ ...r, estimatedPrice: quoteOrder(r, prices).total }))
}
