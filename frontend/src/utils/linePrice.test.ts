import { describe, expect, it } from 'vitest'
import type { OptionGroup, Product } from '../types/product'
import { choose, groupRule, modelPriceLabel, optionsSummary, priceLabel } from './linePrice'

const size: OptionGroup = {
  id: 'g-size',
  name: 'Tamaño',
  required: true,
  multiple: false,
  setsPrice: true,
  options: [
    { id: 'chico', name: 'Chico', price: 450 },
    { id: 'grande', name: 'Grande', price: 1150 },
  ],
}
const filling: OptionGroup = {
  id: 'g-filling',
  name: 'Relleno',
  required: false,
  multiple: false,
  setsPrice: false,
  options: [
    { id: 'fresa', name: 'Fresa', price: 0 },
    { id: 'nutella', name: 'Nutella', price: 60 },
  ],
}
const extras: OptionGroup = {
  id: 'g-extras',
  name: 'Extras',
  required: false,
  multiple: true,
  setsPrice: false,
  options: [
    { id: 'topper', name: 'Topper', price: 80 },
    { id: 'velas', name: 'Velas', price: 30 },
  ],
}

const cake: Product = { id: 'p1', name: 'Pastel', category: 'Pasteles', description: '', photoId: null, basePrice: 0, visible: true, groups: [size, filling, extras] }
const cookie: Product = { ...cake, id: 'p2', name: 'Galleta', basePrice: 25, groups: [] }

describe('choose', () => {
  it('el tamaño reemplaza el precio base y lo demás se suma', () => {
    const choice = choose(cake, ['velas', 'grande', 'nutella', 'topper'])
    expect(choice.unitPrice).toBe(1150 + 60 + 80 + 30)
    // Las opciones salen en el orden de los grupos, no en el que llegaron.
    expect(choice.chosen.map((c) => c.option.id)).toEqual(['grande', 'nutella', 'topper', 'velas'])
    expect(choice.missing).toEqual([])
  })

  it('sin grupo que define el precio, usa el precio base', () => {
    expect(choose(cookie, []).unitPrice).toBe(25)
  })

  it('avisa lo que falta, lo que sobra y los ids que no conoce', () => {
    const choice = choose(cake, ['fresa', 'nutella', 'otra'])
    expect(choice.missing.map((g) => g.name)).toEqual(['Tamaño'])
    expect(choice.tooMany.map((g) => g.name)).toEqual(['Relleno'])
    expect(choice.unknownIds).toEqual(['otra'])
  })
})

describe('textos de precio', () => {
  it('priceLabel dice "Desde" solo si el precio cambia', () => {
    expect(priceLabel(cake)).toBe('Desde $450')
    expect(priceLabel(cookie)).toBe('$25')
    expect(priceLabel({ ...cookie, groups: [filling] })).toBe('Desde $25')
  })

  it('modelPriceLabel cuenta lo que el modelo ya trae', () => {
    expect(modelPriceLabel(cake, ['grande', 'topper'])).toBe('$1,230')
    // Sin tamaño, el cliente lo escoge: parte del más chico.
    expect(modelPriceLabel(cake, ['nutella'])).toBe('Desde $510')
    expect(modelPriceLabel(cookie, [])).toBe('$25')
  })

  it('explica cada grupo en una línea', () => {
    expect(groupRule(size)).toBe('Obligatorio · elige 1 · define el precio')
    expect(groupRule(extras)).toBe('Opcional · elige varias')
    expect(optionsSummary(size)).toBe('Chico $450 · Grande $1,150')
    expect(optionsSummary(filling)).toBe('Fresa · Nutella +$60')
  })
})
