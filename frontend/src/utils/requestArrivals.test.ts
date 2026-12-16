import { describe, expect, it } from 'vitest'
import type { OrderRequest } from '../types/request'
import { arrivalMessage } from './requestArrivals'

function request(id: string, name: string, status: OrderRequest['status'] = 'new'): OrderRequest {
  return {
    id,
    customer: { name, phone: '55 2345 6789' },
    lines: [],
    design: '',
    deliveryAt: new Date(2026, 11, 20, 17, 0),
    delivery: { method: 'pickup' },
    estimatedPrice: 360,
    status,
    createdAt: new Date(2026, 11, 16, 10, 0),
  }
}

describe('aviso de solicitudes nuevas', () => {
  it('no avisa en la primera carga', () => {
    expect(arrivalMessage(undefined, [request('r1', 'Valeria Fuentes')])).toBeUndefined()
  })

  it('no avisa si no llegó nada', () => {
    expect(arrivalMessage(new Set(['r1']), [request('r1', 'Valeria Fuentes')])).toBeUndefined()
  })

  it('dice quién mandó la solicitud que llegó', () => {
    const list = [request('r2', 'Tomás Herrera'), request('r1', 'Valeria Fuentes')]
    expect(arrivalMessage(new Set(['r1']), list)).toBe('Llegó una solicitud de Tomás Herrera')
  })

  it('cuenta las que llegaron juntas', () => {
    const list = [request('r3', 'Inés Mora'), request('r2', 'Tomás Herrera'), request('r1', 'Valeria Fuentes')]
    expect(arrivalMessage(new Set(['r1']), list)).toBe('Llegaron 2 solicitudes nuevas')
  })

  it('ignora las que ya se revisaron desde otro celular', () => {
    expect(arrivalMessage(new Set(['r1']), [request('r2', 'Tomás Herrera', 'accepted')])).toBeUndefined()
  })
})
