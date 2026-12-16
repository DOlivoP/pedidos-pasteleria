import type { OptionInput, ProductInput } from '../../types/product'

/*
  Los productos con los que empieza el modo muestra. Son los mismos que DefaultProducts
  en la API, con los mismos precios inventados.
*/

const SIZES = [10, 15, 20, 25, 30, 40, 50]
const FLAVORS = ['Vainilla', 'Chocolate', 'Red velvet', 'Tres leches', 'Zanahoria']
const FILLINGS = ['Fresa', 'Cajeta', 'Durazno', 'Mango', 'Queso crema', 'Nuez', 'Nutella']

/** Opciones con los precios en el mismo orden que los nombres; las que no traen precio cuestan 0. */
function options(names: string[], prices: number[] = []): OptionInput[] {
  return names.map((name, i) => ({ name, price: prices[i] ?? 0 }))
}

function cake(name: string, perPerson: number): ProductInput {
  return {
    name,
    category: 'Pasteles',
    description: '',
    photoId: null,
    basePrice: 0,
    visible: true,
    groups: [
      { name: 'Tamaño', required: true, multiple: false, setsPrice: true, options: SIZES.map((people) => ({ name: `${people} personas`, price: perPerson * people })) },
      { name: 'Sabor del pan', required: false, multiple: false, setsPrice: false, options: options(FLAVORS) },
      { name: 'Relleno', required: false, multiple: false, setsPrice: false, options: options(FILLINGS) },
      {
        name: 'Extras',
        required: false,
        multiple: true,
        setsPrice: false,
        options: [
          { name: 'Topper', price: 80 },
          { name: 'Letrero de chocolate', price: 60 },
          { name: 'Flores naturales', price: 150 },
          { name: 'Figura de fondant', price: 120 },
          { name: 'Velas', price: 30 },
        ],
      },
    ],
  }
}

export function createDefaultProducts(): ProductInput[] {
  return [
    cake('Pastel redondo', 45),
    cake('Pastel de plancha', 40),
    {
      name: 'Cupcakes',
      category: 'Cupcakes',
      description: '',
      photoId: null,
      basePrice: 30,
      visible: true,
      groups: [
        { name: 'Sabor', required: false, multiple: false, setsPrice: false, options: options(FLAVORS, [0, 0, 5, 8, 5]) },
        { name: 'Relleno', required: false, multiple: false, setsPrice: false, options: options(FILLINGS, [0, 0, 3, 4, 5, 6, 8]) },
      ],
    },
  ]
}
