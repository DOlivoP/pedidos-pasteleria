import { useSyncExternalStore } from 'react'

/** El mismo corte que la clase `lg:` de Tailwind: desde aquí hay barra lateral. */
const DESKTOP_QUERY = '(min-width: 1024px)'

function getQuery(): MediaQueryList | undefined {
  // En las pruebas (jsdom) no existe matchMedia: ahí la app se comporta como en el celular.
  return typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP_QUERY) : undefined
}

function subscribe(onChange: () => void) {
  const query = getQuery()
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

/**
 * Si la ventana tiene ancho de computadora. Sirve para las pantallas que en computadora son
 * otro componente, como la tabla de pedidos; para cambios de estilo bastan las clases `lg:`.
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => getQuery()?.matches ?? false)
}
