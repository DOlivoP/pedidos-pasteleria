import { describe, expect, it } from 'vitest'
import { hasDesktopDesign, sectionOf, visibleSections } from './sections'

describe('visibleSections', () => {
  it('a la dueña le muestra el Resumen', () => {
    expect(visibleSections(true).map((s) => s.id)).toEqual(['today', 'calendar', 'requests', 'stats', 'settings'])
  })

  it('al equipo no le muestra el Resumen', () => {
    expect(visibleSections(false).map((s) => s.id)).toEqual(['today', 'calendar', 'requests', 'settings'])
  })
})

describe('sectionOf', () => {
  it('marca la sección de donde se abrió cada pantalla', () => {
    expect(sectionOf({ name: 'order', id: 'p1' })).toBe('today')
    expect(sectionOf({ name: 'calendar', day: '2026-12-16' })).toBe('calendar')
    expect(sectionOf({ name: 'request', id: 's1' })).toBe('requests')
    expect(sectionOf({ name: 'unpaid' })).toBe('stats')
    expect(sectionOf({ name: 'product', id: 'x' })).toBe('settings')
  })

  it('el link para clientes no pertenece a ninguna sección', () => {
    expect(sectionOf({ name: 'public', slug: 'mi-pasteleria' })).toBeUndefined()
  })
})

describe('hasDesktopDesign', () => {
  it('las secciones con diseño de computadora usan todo el ancho', () => {
    expect(hasDesktopDesign({ name: 'requests' })).toBe(true)
    expect(hasDesktopDesign({ name: 'request', id: 's1' })).toBe(true)
    expect(hasDesktopDesign({ name: 'products' })).toBe(true)
    expect(hasDesktopDesign({ name: 'model', productId: 'x' })).toBe(true)
    expect(hasDesktopDesign({ name: 'stats' })).toBe(true)
    expect(hasDesktopDesign({ name: 'settings' })).toBe(true)
    expect(hasDesktopDesign({ name: 'new' })).toBe(true)
  })

  it('las pantallas sin diseño de computadora siguen en una columna', () => {
    expect(hasDesktopDesign({ name: 'brand' })).toBe(false)
    expect(hasDesktopDesign({ name: 'order', id: 'p1' })).toBe(false)
  })
})
