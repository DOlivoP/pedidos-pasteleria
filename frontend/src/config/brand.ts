import { DEFAULT_PALETTE, type PaletteId } from './palettes.ts'

/*
  Los valores de la marca con los que arranca una pastelería nueva.
  Cada pastelería cambia su nombre, link, paleta y logo en Ajustes > Personalizar; la app usa
  esos valores en lugar de estos (store/BrandProvider.tsx).
  Este archivo también lo leen vite.config.ts (para el manifest de la PWA) y index.html, así
  que no debe importar nada de React. El ícono y el nombre de la app instalada salen de aquí y
  son iguales para todas las pastelerías.
*/

export type Brand = {
  /** Nombre completo, por ejemplo en la pantalla de entrada. */
  name: string
  /** Nombre corto para el ícono instalado en el celular (12 letras o menos). */
  shortName: string
  /** Para el título de la pestaña y la descripción en buscadores. */
  description: string
  /** La paleta de colores (config/palettes.ts). */
  palette: PaletteId
  /** Color de la barra del navegador y del fondo al abrir la app instalada: el fondo de la paleta. */
  themeColor: string
  /** La parte final del link público para clientes en el modo muestra: #/p/<slug>. */
  slug: string
}

export const brand: Brand = {
  name: 'Mi Pastelería',
  shortName: 'Pedidos',
  description: 'Los pedidos de la pastelería: hoy, calendario y cobros.',
  palette: DEFAULT_PALETTE,
  themeColor: '#fbf5f2',
  slug: 'mi-pasteleria',
}

/** La primera letra del nombre, para el logo de respaldo. */
export function brandInitial(name: string = brand.name): string {
  return name.trim().charAt(0).toLocaleUpperCase('es-MX') || '?'
}
