import { describe, expect, it } from 'vitest'
import { fitWithin } from './images'

describe('fitWithin', () => {
  it('reduce el lado más largo a 1200 y conserva la proporción', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1200, height: 900 })
    expect(fitWithin(3000, 4000)).toEqual({ width: 900, height: 1200 })
  })

  it('no agranda una foto que ya es chica', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
})
