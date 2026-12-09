import { useState } from 'react'
import { BackIcon, CloseIcon, SearchIcon } from '../components/icons'
import { OrderList, OrderRow, SectionHeader } from '../components/OrderList'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { goBack, navigate } from '../router'
import { useOrders } from '../store/context'
import type { Order } from '../types/order'
import { addDays, formatShortDate, formatShortDay, formatTime, isSameDay, startOfDay } from '../utils/dates'
import { byDeliveryTime, normalizeText, pluralOrders } from '../utils/orders'
import { useNow } from '../utils/useNow'

/** Marca en color las letras del nombre que coinciden con la búsqueda. */
function Highlight({ text, query }: { text: string; query: string }) {
  // Se normaliza letra por letra para que las posiciones coincidan con el texto original.
  const normalized = Array.from(text, (ch) => normalizeText(ch) || ch).join('')
  const start = normalized.indexOf(normalizeText(query))
  if (!query || start < 0 || normalized.length !== text.length) return <>{text}</>
  const end = start + normalizeText(query).length
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded-[4px] bg-highlight text-inherit">{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  )
}

export function SearchScreen({ initialQuery }: { initialQuery: string }) {
  const { orders, status, retry } = useOrders()
  const now = useNow()
  const [query, setQuery] = useState(initialQuery)

  const q = query.trim()
  const digits = q.replace(/\D/g, '')
  const byPhone = digits.length >= 3 && digits.length === q.replace(/[\s-]/g, '').length
  const matches = q
    ? orders.filter((o) => (byPhone ? o.customer.phone.replace(/\D/g, '').includes(digits) : normalizeText(o.customer.name).includes(normalizeText(q))))
    : []

  const today = startOfDay(now)
  const tomorrow = addDays(today, 1)
  const groups: { title: string; orders: Order[]; leading: (o: Order) => { top: string; bottom: string }; muted?: boolean }[] = [
    {
      title: 'Hoy',
      orders: matches.filter((o) => o.status !== 'cancelled' && isSameDay(o.deliveryAt, today)).sort(byDeliveryTime),
      leading: (o) => ({ top: 'Hoy', bottom: formatTime(o.deliveryAt) }),
    },
    {
      title: 'Atrasados',
      orders: matches.filter((o) => o.status === 'pending' && o.deliveryAt < today).sort(byDeliveryTime),
      leading: (o) => ({ top: formatShortDate(o.deliveryAt), bottom: formatTime(o.deliveryAt) }),
    },
    {
      title: 'Próximos',
      orders: matches.filter((o) => o.status === 'pending' && o.deliveryAt >= tomorrow).sort(byDeliveryTime),
      leading: (o) => ({ top: formatShortDay(o.deliveryAt), bottom: formatTime(o.deliveryAt) }),
    },
    {
      title: 'Ya entregados',
      orders: matches.filter((o) => o.status === 'delivered' && o.deliveryAt < today).sort((a, b) => -byDeliveryTime(a, b)),
      leading: (o) => ({ top: formatShortDate(o.deliveryAt), bottom: 'Entregado' }),
      muted: true,
    },
    {
      title: 'Cancelados',
      orders: matches.filter((o) => o.status === 'cancelled').sort((a, b) => -byDeliveryTime(a, b)),
      leading: (o) => ({ top: formatShortDate(o.deliveryAt), bottom: formatTime(o.deliveryAt) }),
      muted: true,
    },
  ]

  const update = (value: string) => {
    setQuery(value)
    navigate(value ? `/buscar?q=${encodeURIComponent(value)}` : '/buscar', { replace: true })
  }

  let summary = 'Escribe el nombre o el teléfono del cliente.'
  if (q && status === 'loading') summary = 'Buscando…'
  else if (q && matches.length === 0) summary = `No encontramos pedidos con "${q}".`
  else if (q) summary = byPhone ? `${pluralOrders(matches.length)} con el teléfono "${q}".` : `${pluralOrders(matches.length)} de clientes con "${q}". También puedes buscar por teléfono.`

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-1 pt-4 pr-4 pl-1">
        <button type="button" aria-label="Volver" onClick={() => goBack()} className="inline-flex size-12 shrink-0 items-center justify-center text-ink">
          <BackIcon size={24} />
        </button>
        <div className="flex h-13 grow items-center gap-2 rounded-md border-2 border-primary bg-surface pr-1 pl-3.5">
          <span className="inline-flex text-ink-muted">
            <SearchIcon size={20} />
          </span>
          <input
            type="search"
            aria-label="Buscar por nombre o teléfono"
            autoFocus
            enterKeyHint="search"
            value={query}
            onChange={(e) => update(e.target.value)}
            className="h-11 min-w-0 grow bg-transparent text-ink outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" aria-label="Borrar búsqueda" onClick={() => update('')} className="inline-flex size-11 shrink-0 items-center justify-center text-ink-muted">
              <CloseIcon size={18} />
            </button>
          )}
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-3 pb-6 *:shrink-0">
        <p className="text-label font-normal text-ink-muted" aria-live="polite">
          {summary}
        </p>
        {status === 'error' && <LoadError onRetry={retry} />}
        {status === 'loading' && q && <ListSkeleton label="Buscando pedidos…" rows={3} />}
        {status === 'ready' && q && matches.length === 0 && (
          <StateMessage icon={<SearchIcon />} title="Sin resultados">
            Revisa cómo está escrito el nombre o busca por los últimos dígitos del teléfono.
          </StateMessage>
        )}
        {groups
          .filter((g) => g.orders.length > 0)
          .map((g) => (
            <section key={g.title} className="flex flex-col gap-2">
              <SectionHeader title={g.title} caption={pluralOrders(g.orders.length)} />
              <OrderList>
                {g.orders.slice(0, 30).map((o) => (
                  <OrderRow
                    key={o.id}
                    order={o}
                    leading={g.leading(o)}
                    leadingWidth="wide"
                    tone={g.muted ? 'muted' : 'normal'}
                    name={byPhone ? undefined : <Highlight text={o.customer.name} query={q} />}
                  />
                ))}
              </OrderList>
            </section>
          ))}
      </main>
    </div>
  )
}
