import { useMemo, useSyncExternalStore } from 'react'

/**
 * Un enrutador muy pequeño basado en el "#" de la dirección:
 *   #/                       Hoy. En computadora, ?vista=proximos cambia de pestaña y ?pedido=<id> abre el panel
 *   #/calendario?dia=…       Calendario. En computadora, &pedido=<id> abre el panel del pedido
 *   #/pedido/<id>            Detalle
 *   #/pedido/<id>/editar     Editar
 *   #/nuevo?dia=…            Nuevo pedido (o ?solicitud=<id> para crearlo desde una solicitud)
 *   #/buscar?q=…             Buscar
 *   #/ajustes                Ajustes
 *   #/ajustes/marca          Personalizar: nombre, link, color y logo
 *   #/ajustes/equipo         Equipo: quién está y con qué rol
 *   #/ajustes/ia             Conectar con IA: la llave para el servidor MCP
 *   #/ajustes/productos                       Productos
 *   #/ajustes/productos/nuevo                 Nuevo producto (?grupo=<clave> abre un grupo de opciones)
 *   #/ajustes/productos/<id>                  Editar un producto (también con ?grupo=<clave>)
 *   #/ajustes/productos/<id>/modelos/nuevo    Nuevo modelo del catálogo de ese producto
 *   #/ajustes/productos/<id>/modelos/<id>     Editar un modelo
 *   #/ajustes/catalogo/nuevo?pedido=&foto=    Nuevo modelo a partir de la foto de un pedido
 *   #/solicitudes            Bandeja de solicitudes
 *   #/resumen               Resumen del negocio (solo la dueña). ?periodo=dia|semana|mes|anio&desde=AAAA-MM-DD
 *   #/por-cobrar            Los pedidos pendientes que todavía deben dinero
 *   #/solicitud/<id>         Una solicitud
 *   #/p/<slug>               Formulario público para clientes (sin sesión)
 */
export type Route =
  | { name: 'today'; view?: 'next'; order?: string }
  | { name: 'calendar'; day?: string; order?: string }
  | { name: 'order'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'new'; day?: string; requestId?: string }
  | { name: 'search'; q: string }
  | { name: 'settings' }
  | { name: 'brand' }
  | { name: 'team' }
  | { name: 'ai' }
  | { name: 'products' }
  | { name: 'product'; id?: string; group?: string }
  | { name: 'model'; productId?: string; id?: string; fromOrder?: string; photo?: string }
  | { name: 'requests' }
  | { name: 'stats'; period?: string; from?: string }
  | { name: 'unpaid' }
  | { name: 'request'; id: string }
  | { name: 'public'; slug: string }

const NAVIGATE_EVENT = 'app:navigate'

function parse(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  const params = new URLSearchParams(query)
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent)

  switch (parts[0]) {
    case 'calendario':
      return { name: 'calendar', day: params.get('dia') ?? undefined, order: params.get('pedido') ?? undefined }
    case 'pedido':
      if (parts[1] && parts[2] === 'editar') return { name: 'edit', id: parts[1] }
      if (parts[1]) return { name: 'order', id: parts[1] }
      break
    case 'nuevo':
      return { name: 'new', day: params.get('dia') ?? undefined, requestId: params.get('solicitud') ?? undefined }
    case 'buscar':
      return { name: 'search', q: params.get('q') ?? '' }
    case 'por-cobrar':
      return { name: 'unpaid' }
    case 'resumen':
      return { name: 'stats', period: params.get('periodo') ?? undefined, from: params.get('desde') ?? undefined }
    case 'solicitudes':
      return { name: 'requests' }
    case 'solicitud':
      if (parts[1]) return { name: 'request', id: parts[1] }
      break
    case 'p':
      if (parts[1]) return { name: 'public', slug: parts[1] }
      break
    case 'ajustes':
      if (parts[1] === 'marca') return { name: 'brand' }
      if (parts[1] === 'equipo') return { name: 'team' }
      if (parts[1] === 'ia') return { name: 'ai' }
      if (parts[1] === 'productos' && parts[2] && parts[3] === 'modelos' && parts[4]) {
        return { name: 'model', productId: parts[2], id: parts[4] === 'nuevo' ? undefined : parts[4] }
      }
      if (parts[1] === 'productos' && parts[2]) return { name: 'product', id: parts[2] === 'nuevo' ? undefined : parts[2], group: params.get('grupo') ?? undefined }
      if (parts[1] === 'catalogo' && parts[2] === 'nuevo') return { name: 'model', fromOrder: params.get('pedido') ?? undefined, photo: params.get('foto') ?? undefined }
      // Lista de precios y Catálogo ahora viven dentro de Productos.
      if (parts[1] === 'productos' || parts[1] === 'precios' || parts[1] === 'catalogo') return { name: 'products' }
      return { name: 'settings' }
  }
  return { name: 'today', view: params.get('vista') === 'proximos' ? 'next' : undefined, order: params.get('pedido') ?? undefined }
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
