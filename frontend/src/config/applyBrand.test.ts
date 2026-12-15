import { describe, expect, it } from 'vitest'
import { applyBrand } from './applyBrand'
import { getPalette } from './palettes'

describe('applyBrand', () => {
  it('pone todos los colores de la paleta en las variables que lee Tailwind', () => {
    const root = document.createElement('div')
    applyBrand({ palette: 'mora' }, root)
    const mora = getPalette('mora').colors
    expect(root.style.getPropertyValue('--color-primary')).toBe(mora.primary)
    expect(root.style.getPropertyValue('--color-canvas')).toBe(mora.canvas)
    expect(root.style.getPropertyValue('--color-ink-muted')).toBe(mora.inkMuted)
    expect(root.style.getPropertyValue('--color-unpaid-soft')).toBe(mora.unpaidSoft)
  })
})
