import { useEffect } from 'react'
import { useOrders } from '../store/context'
import { AlertIcon, CheckIcon, CloseIcon } from './icons'

/** Cuánto se queda en pantalla un aviso de éxito. Los de error esperan a que los cierren. */
const SUCCESS_MS = 3000

/** Aviso corto arriba de la pantalla, después de guardar un cambio. Arriba no tapa los botones de abajo. */
export function Toast() {
  const { notice, clearNotice } = useOrders()

  useEffect(() => {
    if (notice?.kind !== 'success') return
    const timer = setTimeout(clearNotice, SUCCESS_MS)
    return () => clearTimeout(timer)
  }, [notice, clearNotice])

  if (!notice) return null
  const isError = notice.kind === 'error'

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex justify-center">
      <div
        key={notice.id}
        role={isError ? 'alert' : 'status'}
        className={`pointer-events-auto flex w-full max-w-sm items-center gap-2 rounded-md px-4 py-3 text-label text-white shadow-[0_4px_12px_rgba(17,24,39,0.18)] ${isError ? 'bg-unpaid' : 'bg-ink'}`}
      >
        {isError ? <AlertIcon size={18} /> : <CheckIcon size={18} />}
        <span className="grow">{notice.message}</span>
        <button type="button" aria-label="Cerrar aviso" onClick={clearNotice} className="-m-2 inline-flex size-10 shrink-0 items-center justify-center">
          <CloseIcon size={18} />
        </button>
      </div>
    </div>
  )
}
