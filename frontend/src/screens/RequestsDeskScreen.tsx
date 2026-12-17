import { useState } from 'react'
import { InboxIcon } from '../components/icons'
import { Link } from '../components/Link'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { navigate } from '../router'
import { useRequests } from '../store/context'
import { PaneContext } from '../store/pane'
import type { OrderRequest } from '../types/request'
import { formatShortDay, formatTime, timeAgo } from '../utils/dates'
import { describeLines } from '../utils/lines'
import { formatPrice } from '../utils/payments'
import { useNow } from '../utils/useNow'
import { RequestDetailScreen } from './RequestDetailScreen'

type Tab = 'new' | 'reviewed'

const requestPath = (id: string) => `/solicitud/${encodeURIComponent(id)}`

/**
 * Las solicitudes en computadora: la lista a la izquierda, con las nuevas y las respondidas, y
 * la solicitud elegida a la derecha con sus botones para aceptar o rechazar. Sin una elegida,
 * se muestra la primera de la pestaña. En el celular son RequestsScreen y RequestDetailScreen.
 */
export function RequestsDeskScreen({ selectedId }: { selectedId?: string }) {
  const { status, retry, requests, getRequest } = useRequests()
  const pending = requests.filter((r) => r.status === 'new')
  const reviewed = requests.filter((r) => r.status !== 'new')
  const chosen = selectedId ? getRequest(selectedId) : undefined
  const [tab, setTab] = useState<Tab>(chosen && chosen.status !== 'new' ? 'reviewed' : 'new')
  const list = tab === 'new' ? pending : reviewed
  // La elegida, o la primera de la pestaña. Una que se acaba de rechazar sigue a la vista.
  const shown = chosen ?? list[0]

  const pickTab = (next: Tab) => {
    setTab(next)
    navigate('/solicitudes', { replace: true })
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-8 pt-5 pb-6">
      <header className="shrink-0">
        <h1 className="font-heading text-[30px] leading-[38px] font-bold">Solicitudes</h1>
        <p className="text-label font-normal text-ink-muted">Lo que te piden tus clientes desde tu link. Cuando aceptas una, se vuelve pedido.</p>
      </header>

      <div className="flex min-h-0 flex-1 gap-5">
        <section aria-label="Lista de solicitudes" className="flex w-[360px] shrink-0 flex-col gap-3">
          <div role="tablist" aria-label="Qué solicitudes ver" className="flex gap-1 rounded-md bg-muted p-1">
            <TabButton label={`Nuevas · ${pending.length}`} selected={tab === 'new'} onSelect={() => pickTab('new')} />
            <TabButton label="Respondidas" selected={tab === 'reviewed'} onSelect={() => pickTab('reviewed')} />
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-1">
            {status === 'loading' ? (
              <ListSkeleton label="Cargando las solicitudes…" />
            ) : status === 'error' ? (
              <LoadError onRetry={retry} title="No pudimos cargar las solicitudes" message="Puede ser el internet. Inténtalo de nuevo en un momento." />
            ) : list.length === 0 ? (
              <p className="rounded-lg border border-line bg-surface px-4 py-6 text-center text-ink-muted">
                {tab === 'new' ? 'No hay solicitudes nuevas.' : 'Todavía no respondes ninguna.'}
              </p>
            ) : (
              list.map((request) => <RequestCard key={request.id} request={request} selected={request.id === shown?.id} />)
            )}
          </div>
        </section>

        <section aria-label="Solicitud elegida" className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-surface">
          {shown ? (
            <PaneContext.Provider value={true}>
              <RequestDetailScreen key={shown.id} id={shown.id} />
            </PaneContext.Provider>
          ) : (
            status === 'ready' && (
              <StateMessage
                icon={<InboxIcon size={28} />}
                title={tab === 'new' ? 'No hay solicitudes nuevas' : 'Nada por aquí'}
                className="m-auto border-0"
                action={
                  <Link to="/ajustes" className="font-bold text-primary-ink">
                    Ver mi link para clientes
                  </Link>
                }
              >
                Comparte tu link y aquí aparecen los pedidos que te manden.
              </StateMessage>
            )
          )}
        </section>
      </div>
    </div>
  )
}

function TabButton({ label, selected, onSelect }: { label: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onSelect}
      className={`min-h-11 flex-1 rounded-sm font-bold ${selected ? 'bg-surface text-ink shadow-[0_1px_3px_rgba(60,30,40,0.15)]' : 'text-ink-muted'}`}
    >
      {label}
    </button>
  )
}

const STATUS = {
  new: { label: 'Nueva', style: 'bg-primary-soft text-primary-ink' },
  accepted: { label: 'Aceptada · ya es pedido', style: 'bg-paid-soft text-paid' },
  rejected: { label: 'Rechazada', style: 'bg-muted text-ink-muted' },
} as const

function RequestCard({ request, selected }: { request: OrderRequest; selected: boolean }) {
  const now = useNow()
  const status = STATUS[request.status]
  return (
    <Link
      to={requestPath(request.id)}
      replace
      aria-current={selected ? 'true' : undefined}
      className={`flex shrink-0 flex-col gap-1 rounded-lg border-[1.5px] px-4 py-3.5 text-ink no-underline ${selected ? 'border-primary bg-primary-soft' : 'border-line bg-surface hover:border-line-strong'}`}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate font-bold">{request.customer.name}</span>
        <span className="shrink-0 text-caption text-ink-muted">{timeAgo(request.createdAt, now)}</span>
      </span>
      <span className="truncate">{describeLines(request.lines)}</span>
      <span className="text-caption text-ink-muted">
        Para el {formatShortDay(request.deliveryAt)}, {formatTime(request.deliveryAt)} · {request.delivery.method === 'delivery' ? 'a domicilio' : 'en el local'}
      </span>
      <span className="flex items-center justify-between gap-2 pt-1">
        <span className={`rounded-pill px-2.5 py-0.5 text-caption font-bold ${status.style}`}>{status.label}</span>
        <span className="font-bold">≈ {formatPrice(request.estimatedPrice)}</span>
      </span>
    </Link>
  )
}
