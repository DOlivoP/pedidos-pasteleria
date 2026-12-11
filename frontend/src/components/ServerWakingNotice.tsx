import { useSyncExternalStore } from 'react'
import { isWaitingForServer, subscribeToServerWait } from '../services/serverWait'
import { ClockIcon } from './icons'

/**
 * Aviso mientras la API tarda en responder. En el hosting gratis la API se duerme sin visitas y
 * la primera petición espera a que despierte. Sin el aviso, un cliente en el link de pedidos
 * vería la pantalla cargando sin saber por qué y podría irse.
 */
export function ServerWakingNotice() {
  // useSyncExternalStore conecta React con un valor que vive fuera de él (serverWait.ts) y
  // vuelve a pintar cuando cambia.
  const waiting = useSyncExternalStore(subscribeToServerWait, isWaitingForServer)

  return (
    // role="status" lo lee el lector de pantalla sin interrumpir. El contenedor siempre existe
    // para que el lector note cuando aparece el texto.
    <div role="status" className="pointer-events-none absolute inset-x-3 top-3 z-30 flex justify-center">
      {waiting && (
        <div className="flex w-full max-w-sm items-center gap-2 rounded-md bg-ink px-4 py-3 text-label text-white shadow-[0_4px_12px_rgba(17,24,39,0.18)]">
          <ClockIcon size={18} />
          <span>Despertando el servidor. La primera vez puede tardar hasta un minuto.</span>
        </div>
      )}
    </div>
  )
}
