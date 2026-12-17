import { CalendarIcon, ChartIcon, InboxIcon, SettingsIcon, TodayIcon } from '../components/icons'
import type { Route } from '../router'

/*
  Las secciones de la app. En el celular van en la barra de abajo, sin Ajustes, que se abre
  desde el logo del encabezado. En computadora van todas en la barra lateral.
*/

export type SectionId = 'today' | 'calendar' | 'requests' | 'stats' | 'settings'

export const SECTIONS = [
  { id: 'today', label: 'Hoy', to: '/', Icon: TodayIcon, ownerOnly: false, inBottomNav: true },
  { id: 'calendar', label: 'Calendario', to: '/calendario', Icon: CalendarIcon, ownerOnly: false, inBottomNav: true },
  { id: 'requests', label: 'Solicitudes', to: '/solicitudes', Icon: InboxIcon, ownerOnly: false, inBottomNav: true },
  // El servidor solo le da el Resumen a la dueña, así que al resto ni se le muestra.
  { id: 'stats', label: 'Resumen', to: '/resumen', Icon: ChartIcon, ownerOnly: true, inBottomNav: true },
  { id: 'settings', label: 'Ajustes', to: '/ajustes', Icon: SettingsIcon, ownerOnly: false, inBottomNav: false },
] as const satisfies readonly { id: SectionId; label: string; to: string; Icon: unknown; ownerOnly: boolean; inBottomNav: boolean }[]

/** Las secciones que ve la persona según su rol. */
export function visibleSections(isOwner: boolean) {
  return SECTIONS.filter((section) => isOwner || !section.ownerOnly)
}

/** A qué sección pertenece una pantalla, para marcarla en la barra lateral. */
export function sectionOf(route: Route): SectionId | undefined {
  switch (route.name) {
    case 'today':
    case 'search':
    case 'order':
    case 'edit':
    case 'new':
      return 'today'
    case 'calendar':
      return 'calendar'
    case 'requests':
    case 'request':
      return 'requests'
    case 'stats':
    case 'unpaid':
      return 'stats'
    case 'settings':
    case 'brand':
    case 'team':
    case 'ai':
    case 'products':
    case 'product':
    case 'model':
      return 'settings'
    case 'public':
      return undefined
  }
}

const DESKTOP_ROUTES: Route['name'][] = ['today', 'calendar', 'requests', 'request', 'products', 'product', 'model', 'stats', 'settings', 'new', 'edit']

/** Las pantallas que ya tienen diseño de computadora y ocupan todo el ancho junto a la barra lateral. */
export function hasDesktopDesign(route: Route): boolean {
  return DESKTOP_ROUTES.includes(route.name)
}
