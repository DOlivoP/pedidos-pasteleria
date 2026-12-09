import { useMemo, useSyncExternalStore } from 'react'

/**
 * Un enrutador muy pequeño basado en el "#" de la dirección:
 *   #/                       Hoy
 *   #/calendario?dia=…       Calendario
 *   #/pedido/<id>            Detalle
 *   #/pedido/<id>/editar     Editar
 *   #/nuevo?dia=…            Nuevo pedido
 *   #/buscar?q=…             Buscar
 *   #/ajustes                Ajustes
 *   #/ajustes/precios        Lista de precios
 */
export type Route =
  | { name: 'today' }
  | { name: 'calendar'; day?: string }
  | { name: 'order'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'new'; day?: string }
  | { name: 'search'; q: string }
  | { name: 'settings' }
  | { name: 'prices' }

const NAVIGATE_EVENT = 'app:navigate'

function parse(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  const params = new URLSearchParams(query)
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent)

  switch (parts[0]) {
    case 'calendario':
      return { name: 'calendar', day: params.get('dia') ?? undefined }
    case 'pedido':
      if (parts[1] && parts[2] === 'editar') return { name: 'edit', id: parts[1] }
      if (parts[1]) return { name: 'order', id: parts[1] }
      break
    case 'nuevo':
      return { name: 'new', day: params.get('dia') ?? undefined }
    case 'buscar':
      return { name: 'search', q: params.get('q') ?? '' }
    case 'ajustes':
      return parts[1] === 'precios' ? { name: 'prices' } : { name: 'settings' }
  }
  return { name: 'today' }
}

function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange)
  window.addEventListener('hashchange', onChange)
  window.addEventListener(NAVIGATE_EVENT, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener('hashchange', onChange)
    window.removeEventListener(NAVIGATE_EVENT, onChange)
  }
}

function getHash() {
  return window.location.hash
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, getHash)
  return useMemo(() => parse(hash), [hash])
}

function currentDepth(): number {
  const state = window.history.state as { depth?: number } | null
  return state?.depth ?? 0
}

export function navigate(path: string, options: { replace?: boolean } = {}) {
  const url = '#' + path
  if (options.replace) {
    window.history.replaceState({ depth: currentDepth() }, '', url)
  } else {
    window.history.pushState({ depth: currentDepth() + 1 }, '', url)
  }
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
}

/** Regresa a la pantalla anterior; si se abrió la app directo aquí, va a `fallback`. */
export function goBack(fallback = '/') {
  if (currentDepth() > 0) window.history.back()
  else navigate(fallback, { replace: true })
}
