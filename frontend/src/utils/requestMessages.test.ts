import { describe, expect, it } from 'vitest'
import type { OrderRequest } from '../types/request'
import { timeAgo } from './dates'
import { acceptedMessage, rejectedMessage } from './requestMessages'

const request: OrderRequest = {
  id: 'r1',
  customer: { name: 'Valeria Fuentes', phone: '55 2345 6789' },
  lines: [
    {
      productId: 'p1',
      productName: 'Cupcakes',
      quantity: 12,
      unitPrice: 30,
      options: [
        { optionId: 'o1', group: 'Sabor', name: 'Chocolate', price: 0 },
        { optionId: 'o2', group: 'Relleno', name: 'Cajeta', price: 0 },
      ],
    },
  ],
  design: '',
  deliveryAt: new Date(2026, 11, 12, 17, 0),
  delivery: { method: 'pickup' },
  estimatedPrice: 360,
  status: 'new',
  createdAt: new Date(2026, 11, 9, 10, 0),
}

describe('mensajes para el cliente', () => {
  it('confirma con el nombre de pila, la fecha, lo que pidió y el total', () => {
    expect(acceptedMessage('Dulce Lupe', request, 400)).toBe(
      `Hola Valeria, somos Dulce Lupe. Confirmamos tu pedido para el sábado 12 de diciembre a las 5:00 p. m.: ` +
        '12 × cupcakes · chocolate, cajeta. El total es de $400. Cualquier cambio, escríbenos por aquí.',
    )
  })

  it('si ya pagó anticipo, dice cuánto falta', () => {
    expect(acceptedMessage('Dulce Lupe', request, 400, 150)).toContain('Recibimos tu anticipo de $150 y quedan $250 por pagar.')
  })

  it('rechaza con amabilidad y ofrece otra fecha', () => {
    expect(rejectedMessage('Dulce Lupe', request)).toContain('Gracias por tu pedido para el sábado 12 de diciembre')
  })
})

describe('timeAgo', () => {
  const now = new Date(2026, 11, 9, 15, 30)
  it('dice cuánto pasó en palabras', () => {
    expect(timeAgo(new Date(2026, 11, 9, 15, 30), now)).toBe('hace un momento')
    expect(timeAgo(new Date(2026, 11, 9, 15, 5), now)).toBe('hace 25 min')
    expect(timeAgo(new Date(2026, 11, 9, 10, 0), now)).toBe('hace 5 h')
    expect(timeAgo(new Date(2026, 11, 8, 23, 0), now)).toBe('ayer')
    expect(timeAgo(new Date(2026, 11, 2, 9, 0), now)).toBe('el 2 de diciembre')
  })
})
