import { openDemoSession } from '../authService'
import { readStoredProducts } from '../productsService'
import { readSession } from '../session'
import type { CatalogModel } from '../../types/catalog'
import { hasStoredModels, saveModels } from './catalogStore'
import { putBlob } from './photoStore'

/*
  Lo que la demo pública necesita además de los pedidos y solicitudes de ejemplo: una sesión
  abierta y un catálogo con imágenes. Los dibujos se arman aquí como SVG, para no depender de
  fotos de nadie.
*/

type Drawing = { background: string; art: string }

const PLATE = '<ellipse cx="200" cy="322" rx="150" ry="16" fill="#d9cfc9"/>'

const DRAWINGS: Record<string, Drawing> = {
  'demo-foto-flores': {
    background: '#fbe4ea',
    art: `<rect x="90" y="200" width="220" height="120" rx="14" fill="#fff8f5"/>
      <rect x="125" y="110" width="150" height="98" rx="12" fill="#fff8f5"/>
      <path d="M90 300h220v8a12 12 0 0 1-12 12H102a12 12 0 0 1-12-12zM125 190h150v18H125z" fill="#e9a3b5"/>
      ${flower(150, 112, '#d9587c')}${flower(186, 98, '#f2a7bb')}${flower(222, 110, '#c23f66')}${flower(268, 204, '#f2a7bb')}${flower(296, 218, '#d9587c')}`,
  },
  'demo-foto-chocolate': {
    background: '#f3e3d3',
    art: `<rect x="95" y="150" width="210" height="170" rx="14" fill="#f7d9c4"/>
      <path d="M95 168a18 18 0 0 1 18-18h174a18 18 0 0 1 18 18v34c0 14-20 14-20 0s-22-12-22 4v34c0 14-22 14-22 0v-30c0-14-24-14-24 0v12c0 14-22 14-22 0v-18c0-14-22-12-22 2v38c0 14-22 14-22 0v-42c0-14-36-12-36-2z" fill="#5b3223"/>
      <circle cx="135" cy="138" r="17" fill="#e58aa2"/><circle cx="176" cy="132" r="17" fill="#f6c6d2"/><circle cx="218" cy="134" r="17" fill="#e58aa2"/><circle cx="260" cy="138" r="17" fill="#f6c6d2"/>`,
  },
  'demo-foto-cumple': {
    background: '#dcebf5',
    art: `<rect x="65" y="190" width="270" height="130" rx="14" fill="#fffdf8"/>
      <path d="M65 204a14 14 0 0 1 14-14h242a14 14 0 0 1 14 14v12H65zM65 296h270v10a14 14 0 0 1-14 14H79a14 14 0 0 1-14-14z" fill="#4f8fb8"/>
      ${[120, 160, 200, 240, 280].map((x, i) => `<rect x="${x - 5}" y="140" width="10" height="50" rx="3" fill="${i % 2 ? '#f2b84b' : '#e0607e'}"/><path d="M${x} 116c9 12 7 20 0 20s-9-8 0-20z" fill="#f59f2c"/>`).join('')}
      ${[95, 135, 175, 215, 255, 295].map((x, i) => `<circle cx="${x + 5}" cy="${i % 2 ? 240 : 264}" r="7" fill="${['#e0607e', '#f2b84b', '#63b08f'][i % 3]}"/>`).join('')}`,
  },
  'demo-foto-cupcakes': {
    background: '#e6f0e2',
    art: `${cupcake(120, 170, '#f2a7bb')}${cupcake(280, 170, '#7a4a35')}${cupcake(200, 200, '#fff3d6')}`,
  },
}

function flower(x: number, y: number, color: string): string {
  const petals = [0, 72, 144, 216, 288].map((angle) => `<circle cx="${x}" cy="${y - 11}" r="10" fill="${color}" transform="rotate(${angle} ${x} ${y})"/>`)
  return `${petals.join('')}<circle cx="${x}" cy="${y}" r="7" fill="#f7d774"/>`
}

function cupcake(x: number, y: number, frosting: string): string {
  return `<path d="M${x - 46} ${y + 50}h92l-14 70h-64z" fill="#c98a5b"/>
    <path d="M${x - 20} ${y + 50}l4 70M${x + 20} ${y + 50}l-4 70" stroke="#a96f45" stroke-width="5"/>
    <ellipse cx="${x}" cy="${y + 42}" rx="54" ry="22" fill="${frosting}"/><ellipse cx="${x}" cy="${y + 20}" rx="38" ry="20" fill="${frosting}"/>
    <ellipse cx="${x}" cy="${y}" rx="22" ry="16" fill="${frosting}"/><circle cx="${x}" cy="${y - 18}" r="10" fill="#cf2f4f"/>`
}

function toBlob({ background, art }: Drawing): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 400 400"><rect width="400" height="400" fill="${background}"/>${PLATE}${art}</svg>`
  return new Blob([svg], { type: 'image/svg+xml' })
}

/** Cada modelo dice su producto y opciones por nombre; los ids se crean en cada navegador. */
const MODELS = [
  { id: 'demo-modelo-flores', photoId: 'demo-foto-flores', name: 'Dos pisos con flores', description: 'Betún blanco con flores de azúcar en tonos rosas.', product: 'Pastel redondo', options: ['Tres leches', 'Durazno', 'Flores naturales'] },
  { id: 'demo-modelo-chocolate', photoId: 'demo-foto-chocolate', name: 'Chorreado de chocolate', description: 'Con macarons encima.', product: 'Pastel redondo', options: ['Chocolate', 'Nutella'] },
  { id: 'demo-modelo-cumple', photoId: 'demo-foto-cumple', name: 'Cumpleaños con velas', description: 'Pastel de plancha con confeti de colores.', product: 'Pastel de plancha', options: ['Vainilla', 'Fresa', 'Velas'] },
  { id: 'demo-modelo-cupcakes', photoId: 'demo-foto-cupcakes', name: 'Cupcakes surtidos', description: 'Fresa, chocolate y vainilla, con cereza.', product: 'Cupcakes', options: [] },
]

async function createSampleCatalog(): Promise<void> {
  const products = readStoredProducts()
  await Promise.all(Object.entries(DRAWINGS).map(([id, drawing]) => putBlob(id, toBlob(drawing))))
  saveModels(
    MODELS.flatMap(({ product: productName, options, ...model }): CatalogModel[] => {
      const product = products.find((p) => p.name === productName)
      if (!product) return []
      const optionIds = product.groups.flatMap((g) => g.options.filter((o) => options.includes(o.name)).map((o) => o.id))
      return [{ ...model, productId: product.id, optionIds, visible: true }]
    }),
  )
}

/**
 * Deja lista la demo antes de dibujar la app. Lo que alguien ya cambió en su demo se respeta:
 * el catálogo solo se crea la primera vez.
 */
export async function prepareDemo(): Promise<void> {
  if (!readSession()) openDemoSession()
  if (hasStoredModels()) return
  try {
    await createSampleCatalog()
  } catch (error) {
    // Sin IndexedDB (algunos navegadores en privado) la demo funciona igual, sin catálogo.
    console.error('No se pudo crear el catálogo de la demo', error)
  }
}
