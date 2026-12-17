import type { Stats, StatsPeriod } from '../types/stats'
import { dateKey, parseDateKey } from '../utils/dates'
import { computeStats } from '../utils/stats'
import { requireOwner } from './authService'
import { apiRequest, isApiEnabled } from './http'
import { simulateNetwork } from './mock/network'
import { readStoredOrders } from './ordersService'
import { readStoredRequests } from './requestsService'

/*
  Con la API:
    GET /api/stats?period=week&date=2026-12-15 -> el Resumen del periodo que contiene a ese día (solo la dueña)
  En modo muestra, utils/stats.ts hace las mismas cuentas con los pedidos de este navegador.
*/

/** Como llega el JSON: las fechas son texto, "2026-12-14". */
type StatsDto = Omit<Stats, 'from' | 'to' | 'series'> & {
  from: string
  to: string
  series: { date: string; orders: number; amount: number }[]
}

export async function getStats(period: StatsPeriod, date: Date): Promise<Stats> {
  if (isApiEnabled()) {
    const dto = await apiRequest<StatsDto>('GET', `/stats?period=${period}&date=${dateKey(date)}`)
    return {
      ...dto,
      from: parseDateKey(dto.from)!,
      to: parseDateKey(dto.to)!,
      series: dto.series.map((p) => ({ ...p, date: parseDateKey(p.date)! })),
    }
  }
  await simulateNetwork()
  requireOwner()
  return computeStats(readStoredOrders(), period, date, readStoredRequests())
}
