import { describe, expect, it } from 'vitest'
import { covers } from './ranges'

const day = (d: number) => new Date(2026, 11, d)
const range = (from: number, to: number) => ({ from: day(from), to: day(to) })

describe('covers', () => {
  it('un rango cargado cubre lo que queda dentro', () => {
    expect(covers([range(1, 20)], range(5, 10))).toBe(true)
    expect(covers([range(1, 20)], range(1, 20))).toBe(true)
  })

  it('no cubre si se sale por cualquier lado', () => {
    expect(covers([range(5, 20)], range(1, 10))).toBe(false)
    expect(covers([range(1, 10)], range(5, 15))).toBe(false)
    expect(covers([], range(1, 2))).toBe(false)
  })

  it('junta rangos pegados o encimados, en cualquier orden', () => {
    expect(covers([range(10, 20), range(1, 10)], range(5, 15))).toBe(true)
    expect(covers([range(1, 12), range(8, 20)], range(5, 18))).toBe(true)
  })

  it('un hueco entre dos rangos no cuenta', () => {
    expect(covers([range(1, 9), range(10, 20)], range(5, 15))).toBe(false)
  })
})
