import { useEffect, type ReactNode } from 'react'
import { useOrders } from '../store/context'
import { AlertIcon, SearchIcon } from './icons'
import { BackHeader } from './ui'

/*
  Los estados que comparten todas las pantallas: cargando, vacío y error.
  Así cada pantalla los muestra igual y con los mismos textos.
*/

type Tone = 'neutral' | 'danger'

/** Una tarjeta centrada con ícono, título, explicación y una acción opcional. */
export function StateMessage({
  icon,
  tone = 'neutral',
  title,
  children,
  action,
  className = '',
}: {
  icon: ReactNode
  tone?: Tone
  title: string
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  const iconColors = tone === 'danger' ? 'bg-unpaid-soft text-unpaid' : 'bg-primary-soft text-primary-ink'
  return (
    <div role={tone === 'danger' ? 'alert' : undefined} className={`flex flex-col items-center gap-3 rounded-lg border border-line bg-surface px-6 py-8 text-center ${className}`}>
      <span className={`inline-flex size-12 items-center justify-center rounded-md ${iconColors}`}>{icon}</span>
      <h2 className="font-heading text-section">{title}</h2>
      {children && <p className="text-ink-muted">{children}</p>}
      {action}
    </div>
  )
}

/** El error al cargar, con el botón para volver a intentar. Por defecto habla de los pedidos. */
export function LoadError({
  onRetry,
  className = '',
  title = 'No pudimos cargar los pedidos',
  message = 'Puede ser el internet. Tus pedidos están guardados, no se perdió nada.',
}: {
  onRetry: () => void
  className?: string
  title?: string
  message?: string
}) {
  return (
    <StateMessage
      icon={<AlertIcon size={24} />}
      tone="danger"
      title={title}
      className={className}
      action={
        <button type="button" onClick={onRetry} className="mt-1 h-12 rounded-md bg-primary px-6 font-bold text-white hover:bg-primary-hover active:bg-primary-hover">
          Intentar de nuevo
        </button>
      }
    >
      {message}
    </StateMessage>
  )
}

/** Bloques grises que ocupan el lugar de la lista mientras carga. */
export function ListSkeleton({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex h-16 items-center gap-3 border-b border-line px-4 last:border-b-0">
            <div className="h-4 w-10 animate-pulse rounded-sm bg-muted" />
            <div className="flex grow flex-col gap-2">
              <div className="h-3.5 w-2/5 animate-pulse rounded-sm bg-muted" />
              <div className="h-3 w-3/5 animate-pulse rounded-sm bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Lo que se ve cuando una pantalla pide un pedido que todavía no está en memoria: cargando,
 * error de conexión o pedido que no existe. Si la carga inicial ya terminó y el pedido no
 * llegó, puede ser uno viejo, fuera de lo que se carga al abrir: se le pide al servidor.
 */
export function MissingOrder({ id, title }: { id: string; title: string }) {
  const { status, retry, fetchOrder, fetchStatus } = useOrders()
  const fetched = fetchStatus(id)

  useEffect(() => {
    if (status === 'ready') fetchOrder(id)
  }, [status, id, fetchOrder])

  return (
    <div className="flex h-full flex-col">
      <BackHeader title={title} />
      <div className="p-4">
        {status === 'loading' || (status === 'ready' && fetched === 'loading') ? (
          <ListSkeleton label="Cargando el pedido…" rows={3} />
        ) : status === 'error' ? (
          <LoadError onRetry={retry} />
        ) : fetched === 'error' ? (
          <LoadError onRetry={() => fetchOrder(id)} title="No pudimos cargar el pedido" message="Puede ser el internet. Vuelve a intentarlo en un momento." />
        ) : (
          <StateMessage icon={<SearchIcon />} title="No encontramos este pedido">
            Puede que lo hayan borrado o que el enlace esté incompleto.
          </StateMessage>
        )}
      </div>
    </div>
  )
}
