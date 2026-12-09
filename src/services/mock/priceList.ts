import type { PriceList } from '../../types/prices'

/** Precios inventados para el modo muestra. La pastelería los cambia en Ajustes. */
export function createDefaultPriceList(): PriceList {
  return {
    cakePerPerson: { round: 45, sheet: 40 },
    extraTier: 250,
    cupcake: 30,
    individual: 60,
    flavors: [
      { name: 'Vainilla', extraPerPortion: 0 },
      { name: 'Chocolate', extraPerPortion: 0 },
      { name: 'Red velvet', extraPerPortion: 5 },
      { name: 'Tres leches', extraPerPortion: 8 },
      { name: 'Zanahoria', extraPerPortion: 5 },
    ],
    fillings: [
      { name: 'Fresa', extraPerPortion: 0 },
      { name: 'Cajeta', extraPerPortion: 0 },
      { name: 'Durazno', extraPerPortion: 3 },
      { name: 'Mango', extraPerPortion: 4 },
      { name: 'Queso crema', extraPerPortion: 5 },
      { name: 'Nuez', extraPerPortion: 6 },
      { name: 'Nutella', extraPerPortion: 8 },
    ],
    decoration: { simple: 0, medium: 200, elaborate: 450 },
    extras: [
      { name: 'Topper', price: 80 },
      { name: 'Letrero de chocolate', price: 60 },
      { name: 'Flores naturales', price: 150 },
      { name: 'Figura de fondant', price: 120 },
      { name: 'Velas', price: 30 },
    ],
    delivery: 80,
  }
}
