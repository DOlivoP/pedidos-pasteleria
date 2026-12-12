import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { compressImage } from '../utils/images'
import { usePhotoUrl } from '../utils/usePhotoUrl'
import { CameraIcon, CloseIcon, ImageIcon, TrashIcon } from './icons'

/** Una foto guardada, por su id. Mientras carga se ve un bloque gris. isPublic es para el link de clientes. */
export function StoredPhoto({ id, alt, className = '', isPublic = false }: { id: string; alt: string; className?: string; isPublic?: boolean }) {
  const state = usePhotoUrl(id, isPublic)
  if (state.status === 'ready') return <img src={state.url} alt={alt} className={`object-cover ${className}`} />
  return (
    <div role="img" aria-label={state.status === 'error' ? 'No se pudo cargar la foto' : alt} className={`flex items-center justify-center bg-muted text-ink-muted ${className}`}>
      {state.status === 'error' ? <ImageIcon size={24} /> : <span className="sr-only">Cargando la foto…</span>}
    </div>
  )
}

/**
 * Una foto que todavía no se guarda (vista previa local). La dirección se crea y
 * se libera en el mismo efecto, y se pone directo en el <img> para no guardarla en el estado.
 */
export function BlobPhoto({ blob, alt, className = '' }: { blob: Blob; alt: string; className?: string }) {
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (img.current) img.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return <img ref={img} alt={alt} className={`bg-muted object-cover ${className}`} />
}

/**
 * Botón para escoger una foto de la galería o tomarla con la cámara.
 * La reduce en el navegador antes de entregarla; si algo falla, muestra el error.
 */
export function PhotoPicker({
  onPick,
  children,
  className = '',
  maxSide,
  type,
}: {
  onPick: (blob: Blob) => void
  children: ReactNode
  className?: string
  /** Para el logo: más chico y en PNG, para no perder el fondo transparente. */
  maxSide?: number
  type?: 'image/jpeg' | 'image/png'
}) {
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handle(file: File | undefined) {
    if (!file) return
    setError('')
    setBusy(true)
    try {
      onPick(await compressImage(file, maxSide, undefined, type))
    } catch {
      setError('No pudimos abrir esa foto. Prueba con otra.')
    } finally {
      setBusy(false)
      // Para poder escoger la misma foto otra vez.
      if (input.current) input.current.value = ''
    }
  }

  return (
    // relative: el campo escondido se coloca dentro de esta caja; si no, enfocarlo recorre toda la página.
    <div className="relative flex flex-col gap-1">
      <input ref={input} id={inputId} type="file" accept="image/*" className="peer sr-only" onChange={(e) => void handle(e.target.files?.[0])} />
      {/* El campo real está escondido; cuando recibe el foco con teclado, el contorno se dibuja en la etiqueta. */}
      <label
        htmlFor={inputId}
        aria-busy={busy}
        className={`cursor-pointer peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${busy ? 'opacity-60' : ''} ${className}`}>
        {busy ? 'Preparando la foto…' : children}
      </label>
      {error && (
        <p role="alert" className="text-label font-bold text-unpaid">
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * Una foto que se escoge dentro de un formulario y se sube al guardarlo. Muestra la vista previa
 * y un botón para quitarla. La usan el formulario público y el de nuevo pedido.
 */
export function PhotoField({
  label,
  alt,
  hint,
  photo,
  onChange,
}: {
  label: string
  alt: string
  hint?: string
  photo: Blob | undefined
  onChange: (photo: Blob | undefined) => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-label">{label}</div>
      {photo ? (
        <div className="flex items-center gap-3">
          <BlobPhoto blob={photo} alt={alt} className="size-24 shrink-0 rounded-md" />
          <button type="button" onClick={() => onChange(undefined)} className="inline-flex h-11 items-center gap-1 px-2 text-label text-unpaid">
            <TrashIcon size={18} /> Quitar
          </button>
        </div>
      ) : (
        <PhotoPicker onPick={onChange} className="flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-line-strong bg-surface text-label">
          <CameraIcon size={20} /> Agregar una foto
        </PhotoPicker>
      )}
      {hint && <p className="text-caption text-ink-muted">{hint}</p>}
    </div>
  )
}

/**
 * La foto en pantalla completa, con acciones abajo. Escape o el botón cierran.
 * Se dibuja en el body con un portal, así no depende de los estilos de la pantalla donde se abre.
 */
export function PhotoViewer({ id, alt, onClose, actions }: { id: string; alt: string; onClose: () => void; actions?: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null)
  // Al abrir, el foco pasa al botón de cerrar; al cerrar, regresa a la miniatura que abrió el visor.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    close.current?.focus()
    return () => opener?.focus()
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-50 flex flex-col bg-ink">
      <div className="flex shrink-0 justify-end p-2">
        <button ref={close} type="button" aria-label="Cerrar" onClick={onClose} className="inline-flex size-12 items-center justify-center text-white">
          <CloseIcon size={24} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2">
        <StoredPhoto id={id} alt={alt} className="max-h-full max-w-full !object-contain" />
      </div>
      {actions && <div className="flex shrink-0 flex-col gap-2 p-4 pb-[calc(16px+env(safe-area-inset-bottom))]">{actions}</div>}
    </div>,
    document.body,
  )
}
