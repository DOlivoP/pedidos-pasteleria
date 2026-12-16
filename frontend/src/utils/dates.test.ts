import { describe, expect, it } from 'vitest'
import { dateKey, daysSinceMonday, startOfWeek } from './dates'

describe('semanas que empiezan en lunes', () => {
  it('cuenta los días desde el lunes', () => {
    expect(daysSinceMonday(new Date(2026, 11, 14))).toBe(0) // lunes
    expect(daysSinceMonday(new Date(2026, 11, 16))).toBe(2) // miércoles
    expect(daysSinceMonday(new Date(2026, 11, 20))).toBe(6) // domingo
  })

  it('el domingo pertenece a la semana que empezó el lunes anterior', () => {
    expect(dateKey(startOfWeek(new Date(2026, 11, 20)))).toBe('2026-12-14')
    expect(dateKey(startOfWeek(new Date(2026, 11, 14)))).toBe('2026-12-14')
  })

  it('cruza de mes y de año', () => {
    // El 1 de enero de 2027 es viernes: su semana empezó el lunes 28 de diciembre.
    expect(dateKey(startOfWeek(new Date(2027, 0, 1)))).toBe('2026-12-28')
  })
})
