import type { DateRange } from '../services/ordersService'

/*
  Los rangos de fechas que la app ya cargó. Con ellos el almacén sabe si un mes del Calendario
  ya está en memoria o si hay que pedirlo.
*/

/** "2026-12-01T06:00:00.000Z|2027-01-01T06:00:00.000Z": para reconocer un rango que ya se pidió. */
export function rangeKey({ from, to }: DateRange): string {
  return `${from.toISOString()}|${to.toISOString()}`
}

/**
 * Si los rangos cargados cubren todo el rango pedido, aunque sea juntando varios: con la
 * ventana inicial y diciembre cargado aparte, un rango que cruza los dos también está completo.
 */
export function covers(loaded: DateRange[], wanted: DateRange): boolean {
  let reached = wanted.from.getTime()
  // Se recorren de la fecha más temprana a la más tardía, avanzando mientras no haya hueco.
  for (const range of [...loaded].sort((a, b) => a.from.getTime() - b.from.getTime())) {
    if (range.from.getTime() > reached) break
    reached = Math.max(reached, range.to.getTime())
    if (reached >= wanted.to.getTime()) return true
  }
  return reached >= wanted.to.getTime()
}
