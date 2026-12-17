import { describe, expect, it } from 'vitest'
import { dayDots, monthWeeks } from './calendar'

describe('dayDots', () => {
  it('pone un punto por pedido hasta cuatro', () => {
    expect(dayDots(0)).toEqual({ dots: 0, more: false, busy: false })
    expect(dayDots(4)).toEqual({ dots: 4, more: false, busy: false })
  })

  it('con más de cuatro agrega el +, y con seis o más marca el día como cargado', () => {
    expect(dayDots(5)).toEqual({ dots: 4, more: true, busy: false })
    expect(dayDots(6)).toEqual({ dots: 4, more: true, busy: true })
  })
})

describe('monthWeeks', () => {
  it('empieza en lunes y deja huecos antes del 1 y después del último día', () => {
    // Diciembre de 2026 empieza en martes y termina en jueves.
    const weeks = monthWeeks(new Date(2026, 11, 16))
    expect(weeks).toHaveLength(5)
    expect(weeks[0]![0]).toBeNull()
    expect(weeks[0]![1]!.getDate()).toBe(1)
    expect(weeks[4]![3]!.getDate()).toBe(31)
    expect(weeks[4]!.slice(4)).toEqual([null, null, null])
  })
})
