import { BottomNav } from '../components/BottomNav'
import { InboxIcon } from '../components/icons'
import { Link } from '../components/Link'
import { SectionHeader } from '../components/OrderList'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { useRequests } from '../store/context'
import type { OrderRequest } from '../types/request'
import { formatShortDay, formatTime, timeAgo } from '../utils/dates'
import { describeLines } from '../utils/lines'
import { formatPrice } from '../utils/payments'
import { useNow } from '../utils/useNow'

/** La bandeja: lo que mandaron los clientes desde el link, para aceptar o rechazar. */
export function RequestsScreen() {
  const { status, retry, requests } = useRequests()
  const pending = requests.filter((r) => r.status === 'new')
  const reviewed = requests.filter((r) => r.status !== 'new')

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 px-4 pt-5 pb-2">
        <h1 className="font-heading text-title">Solicitudes</h1>
        <div className="text-label font-normal text-ink-muted">Pedidos que mandaron los clientes desde tu link</div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        {status === 'loading' ? (
          <ListSkeleton label="Cargando las solicitudes…" />
        ) : status === 'error' ? (
          <LoadError onRetry={retry} title="No pudimos cargar las solicitudes" />
        ) : (
          <>
            <section className="flex flex-col gap-2">
              <SectionHeader title="Por revisar" caption={pending.length === 1 ? '1 solicitud' : `${pending.length} solicitudes`} />
              {pending.length === 0 ? (
                <StateMessage icon={<InboxIcon size={28} />} title="No hay solicitudes nuevas" action={<Link to="/ajustes" className="font-bold text-primary-ink">Ver mi link para clientes</Link>}>
                  Comparte tu link y aquí aparecen los pedidos que te manden.
                </StateMessage>
              ) : (
                <RequestList requests={pending} />
              )}
            </section>

            {reviewed.length > 0 && (
              <section className="flex flex-col gap-2">
                <SectionHeader title="Revisadas" />
                <RequestList requests={reviewed} />
              </section>
            )}
          </>
        )}
      </main>

      <BottomNav active="requests" />
    </div>
  )
}

function RequestList({ requests }: { requests: OrderRequest[] }) {
  const now = useNow()
  return (
    <ul className="overflow-hidden rounded-lg border border-line bg-surface">
      {requests.map((r) => (
        <li key={r.id} className="border-b border-line last:border-b-0">
          <Link to={`/solicitud/${encodeURIComponent(r.id)}`} className={`flex min-h-16 items-center gap-3 py-3 pr-3 pl-4 no-underline ${r.status === 'new' ? 'text-ink' : 'text-ink-muted'}`}>
            <div className="min-w-0 grow">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-bold">{r.customer.name}</span>
                <span className="shrink-0 text-caption text-ink-muted">{timeAgo(r.createdAt, now)}</span>
              </div>
              <div className="truncate text-label font-normal text-ink-muted">{describeLines(r.lines)}</div>
              <div className="flex items-baseline justify-between gap-2 text-label font-normal">
                <span>
                  Para el {formatShortDay(r.deliveryAt)}, {formatTime(r.deliveryAt)}
                </span>
                {r.status === 'new' ? <span className="font-bold text-ink">≈ {formatPrice(r.estimatedPrice)}</span> : <StatusLabel request={r} />}
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function StatusLabel({ request }: { request: OrderRequest }) {
  if (request.status === 'accepted') return <span className="font-bold text-paid">Aceptada</span>
  if (request.status === 'rejected') return <span className="font-bold text-unpaid">Rechazada</span>
  return <span className="font-bold text-deposit">Nueva</span>
}
