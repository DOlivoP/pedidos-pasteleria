/*
  Las paletas de colores que puede escoger una pastelería en Ajustes > Personalizar.
  Cada una define todos los colores de la app, no solo el principal: fondo, tarjetas, texto,
  bordes, botones y estados de pago. La API solo guarda cuál escogió ("fresa", "pistache"...).

  Todos los pares de texto y fondo pasan el contraste AA: palettes.test.ts lo mide en cada
  paleta. Si cambias un color, corre las pruebas.
  Este archivo lo leen también vite.config.ts y pwa-assets.config.ts, así que no importa React.
*/

export type PaletteId = 'fresa' | 'pistache' | 'mora' | 'caramelo'

export type PaletteColors = {
  /** Fondo de la app. */
  canvas: string
  /** Tarjetas y controles. */
  surface: string
  /** Fondos apagados: días que ya pasaron, controles segmentados. */
  muted: string
  /** Texto principal. */
  ink: string
  /** Texto secundario. */
  inkMuted: string
  /** Bordes de tarjetas y separadores. */
  line: string
  /** Bordes de controles: 3:1 o más contra el fondo. */
  lineStrong: string
  /** Botones, selección y enlaces. Con texto blanco encima. */
  primary: string
  primaryHover: string
  /** Fondo de lo seleccionado. */
  primarySoft: string
  /** Texto del color principal sobre fondos claros. */
  primaryInk: string
  /** Letras que coinciden al buscar. */
  highlight: string
  paid: string
  paidSoft: string
  deposit: string
  depositSoft: string
  unpaid: string
  unpaidSoft: string
}

export type Palette = { id: PaletteId; name: string; colors: PaletteColors }

// Los estados de pago son iguales en las cuatro: verde, ámbar y rojo se leen bien sobre todos
// los fondos y así conservan su significado al cambiar de paleta.
const paymentColors = {
  paid: '#1d6646',
  paidSoft: '#dcf2e4',
  deposit: '#7f5200',
  depositSoft: '#fcefcc',
  unpaid: '#ae2230',
  unpaidSoft: '#fde3e3',
}

export const PALETTES: Palette[] = [
  {
    id: 'fresa',
    name: 'Fresa con crema',
    colors: {
      canvas: '#fbf5f2',
      surface: '#ffffff',
      muted: '#f6ebe7',
      ink: '#2a1d22',
      inkMuted: '#6b5560',
      line: '#eedfe0',
      lineStrong: '#9c8189',
      primary: '#b0305a',
      primaryHover: '#97264c',
      primarySoft: '#fbe4ec',
      primaryInk: '#8a2246',
      highlight: '#fcefcc',
      ...paymentColors,
    },
  },
  {
    id: 'pistache',
    name: 'Pistache',
    colors: {
      canvas: '#f7f6ee',
      surface: '#ffffff',
      muted: '#eeeedf',
      ink: '#1f2a22',
      inkMuted: '#56645a',
      line: '#e3e5d6',
      lineStrong: '#78846f',
      primary: '#3b7052',
      primaryHover: '#305d44',
      primarySoft: '#e3efe4',
      primaryInk: '#2b553d',
      highlight: '#fcefcc',
      ...paymentColors,
    },
  },
  {
    id: 'mora',
    name: 'Mora',
    colors: {
      canvas: '#f8f5fb',
      surface: '#ffffff',
      muted: '#efe9f6',
      ink: '#241f33',
      inkMuted: '#625a75',
      line: '#e7e1ef',
      lineStrong: '#857c9b',
      primary: '#6248a8',
      primaryHover: '#523b90',
      primarySoft: '#ece5f8',
      primaryInk: '#4c3790',
      highlight: '#fcefcc',
      ...paymentColors,
    },
  },
  {
    id: 'caramelo',
    name: 'Caramelo',
    colors: {
      canvas: '#fbf6ee',
      surface: '#ffffff',
      muted: '#f3e9da',
      ink: '#2b2119',
      inkMuted: '#6b5a4b',
      line: '#eee2d0',
      lineStrong: '#917a63',
      primary: '#99521f',
      primaryHover: '#83451a',
      primarySoft: '#f8e8d8',
      primaryInk: '#76401a',
      highlight: '#fcefcc',
      ...paymentColors,
    },
  },
]

/** La que recibe una pastelería nueva. Igual que Palette.DEFAULT en la API. */
export const DEFAULT_PALETTE: PaletteId = 'fresa'

export function isPaletteId(value: unknown): value is PaletteId {
  return PALETTES.some((p) => p.id === value)
}

/** La paleta con ese id. Si llega uno desconocido, la de por defecto. */
export function getPalette(id: string | undefined): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES.find((p) => p.id === DEFAULT_PALETTE)!
}

/** "inkMuted" queda "--color-ink-muted": la variable que leen las clases de Tailwind. */
export function cssVariable(token: keyof PaletteColors): string {
  return '--color-' + token.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
}

/**
 * Antes cada pastelería guardaba un color libre. Este navegador puede tener guardado uno de
 * esos en localStorage: se pasa a la paleta de su mismo tono, igual que hizo la migración V12
 * con la base de datos.
 */
export function paletteFromLegacyColor(color: string | undefined): PaletteId {
  switch (color?.trim().toLowerCase()) {
    case '#15803d':
      return 'pistache'
    case '#1d4ed8':
    case '#6d28d9':
      return 'mora'
    case '#c2410c':
    case '#92400e':
      return 'caramelo'
    default:
      return DEFAULT_PALETTE
  }
}
