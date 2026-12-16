import type { ReactNode } from 'react'
import { CloseIcon, InfoIcon } from './icons'

/* Los textos de ayuda de una pantalla. El estado abierto o cerrado viene de useHelp. */

export function HelpNote({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null
  return (
    <div className="flex items-start gap-2 rounded-md bg-primary-soft/50 py-2 pr-1 pl-3 text-label font-normal text-ink">
      <p className="grow py-1.5">{children}</p>
      <button type="button" aria-label="Cerrar la ayuda" onClick={onClose} className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-ink-muted">
        <CloseIcon size={18} />
      </button>
    </div>
  )
}

/** El botón del encabezado que vuelve a abrir la ayuda. Solo se ve cuando está cerrada. */
export function HelpButton({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  if (open) return null
  return (
    <button type="button" aria-label="Ver la ayuda" onClick={onOpen} className="inline-flex size-12 shrink-0 items-center justify-center text-ink-muted">
      <InfoIcon size={22} />
    </button>
  )
}
