/*
  La demo pública: la app con datos de ejemplo, sin cuenta y sin servidor. Se abre con /?demo.

  Vive en la dirección y no en una variable guardada. Así cada pestaña sabe en qué modo está, el
  link se puede compartir y recargar no la cierra: el enrutador solo cambia lo que va después
  del "#". Entrar y salir siempre recargan la página, para no mezclar el estado de los dos modos.
*/

/** Lo que se agrega a la dirección para abrir la demo. */
export const DEMO_QUERY = '?demo'

export function isDemo(): boolean {
  return new URLSearchParams(window.location.search).has('demo')
}

/** Regresa a la entrada de la app real. */
export function leaveDemo(): void {
  window.location.assign('/')
}
