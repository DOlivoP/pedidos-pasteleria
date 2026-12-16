import { describe, expect, it } from 'vitest'
import { sectionOf, visibleSections } from './sections'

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
