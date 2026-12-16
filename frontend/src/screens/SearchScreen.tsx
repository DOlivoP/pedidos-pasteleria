import { useEffect, useState } from 'react'
import { BackIcon, CloseIcon, SearchIcon } from '../components/icons'
import { OrderList, OrderRow, SectionHeader } from '../components/OrderList'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { goBack, navigate } from '../router'
import { SEARCH_LIMIT, SEARCH_MIN_LENGTH } from '../services/ordersService'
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

/** Lo que regresó una búsqueda, marcado con el texto que se buscó. */
type Result = { key: string; status: 'ready'; ids: string[] } | { key: string; status: 'error' }

/** Cuánto esperar después de la última letra antes de preguntar: no se manda una petición por letra. */
const PAUSE_MS = 300

export function SearchScreen({ initialQuery }: { initialQuery: string }) {
  const { getOrder, searchOrders } = useOrders()
  const now = useNow()
  const [query, setQuery] = useState(initialQuery)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result>()

  const q = query.trim()
  const digits = q.replace(/\D/g, '')
  const byPhone = digits.length >= 3 && digits.length === q.replace(/[\s-]/g, '').length
  const canSearch = q.length >= SEARCH_MIN_LENGTH
  const key = `${q}|${attempt}`

  // Busca en el servidor, en todos los pedidos y no solo en los cargados al abrir.
  useEffect(() => {
    if (!canSearch) return
    let cancelled = false
    const timer = setTimeout(() => {
      searchOrders(q).then(
        (found) => !cancelled && setResult({ key, status: 'ready', ids: found.map((o) => o.id) }),
        () => !cancelled && setResult({ key, status: 'error' }),
      )
    }, PAUSE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // key ya incluye el texto y el intento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, canSearch])

  const status = !canSearch ? 'idle' : result?.key === key ? result.status : 'loading'
  // Se leen del almacén y no de la respuesta, para que un cambio hecho después (un pago) se vea aquí.
  const matches = result?.key === key && result.status === 'ready' ? result.ids.map(getOrder).filter((o): o is Order => o !== undefined) : []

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
  if (q && !canSearch) summary = 'Escribe al menos dos letras o números.'
  else if (status === 'loading') summary = 'Buscando…'
  else if (status === 'error') summary = 'No pudimos buscar.'
  else if (q && matches.length === 0) summary = `No encontramos pedidos con "${q}".`
  else if (q) {
    summary = byPhone ? `${pluralOrders(matches.length)} con el teléfono "${q}".` : `${pluralOrders(matches.length)} de clientes con "${q}". También puedes buscar por teléfono.`
    if (matches.length >= SEARCH_LIMIT) summary += ` Son los ${SEARCH_LIMIT} más recientes: escribe más para afinar.`
  }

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
        {status === 'error' && <LoadError onRetry={() => setAttempt((n) => n + 1)} title="No pudimos buscar" message="Puede ser el internet. Vuelve a intentarlo en un momento." />}
        {status === 'loading' && <ListSkeleton label="Buscando pedidos…" rows={3} />}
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
