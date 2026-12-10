import { describe, expect, it } from 'vitest'
import { applyBrand } from './applyBrand'
import { brand } from './brand'

describe('applyBrand', () => {
  it('pone el color principal en la variable CSS', () => {
    const root = document.createElement('div')
    applyBrand({ ...brand, primaryColor: '#123456' }, root)
    expect(root.style.getPropertyValue('--brand-primary')).toBe('#123456')
  })
})
