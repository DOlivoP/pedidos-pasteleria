import { BackIcon, CalendarIcon, ForwardIcon, PlusIcon } from '../components/icons'
import { Link } from '../components/Link'
import { OrderPanel } from '../components/OrderPanel'
import { PaymentChip } from '../components/PaymentChip'
import { LoadError } from '../components/states'
import { navigate } from '../router'
import { useOrders } from '../store/context'
import type { Order } from '../types/order'
import { BUSY_DAY, dayDots, MAX_DOTS, monthWeeks, useMonthOrders } from '../utils/calendar'
import { capitalize, DAY_NAMES, DAY_SHORT, dateKey, formatTime, isSameDay, MONTHS, parseDateKey, startOfDay } from '../utils/dates'
import { describeOrder, ordersOnDay, pluralOrders, remainingTotal } from '../utils/orders'
import { formatPrice } from '../utils/payments'
import { useNow } from '../utils/useNow'

/** Los encabezados en el orden del calendario, que empieza en lunes. */
const WEEK_HEADERS = [...DAY_SHORT.slice(1), DAY_SHORT[0]]

function pathFor(day: Date, orderId?: string): string {
  return `/calendario?dia=${dateKey(day)}${orderId ? `&pedido=${encodeURIComponent(orderId)}` : ''}`
}

/**
 * El calendario en computadora: el mes completo en grande, con un punto por pedido en cada día,
 * y a la derecha los pedidos del día elegido. Al abrir uno, su detalle sale en el mismo panel
 * que en la tabla de pedidos. En el celular esta pantalla es CalendarScreen.
 */
export function CalendarDeskScreen({ day, openId }: { day?: string; openId?: string }) {
  const now = useNow()
  const today = startOfDay(now)
  const selected = (day && parseDateKey(day)) || today
  const { orders, counts, status, retry } = useMonthOrders(selected)

  const select = (date: Date) => navigate(pathFor(date), { replace: true })
  const moveMonth = (delta: number) => {
    const first = new Date(selected.getFullYear(), selected.getMonth() + delta, 1)
    const isTodaysMonth = first.getFullYear() === today.getFullYear() && first.getMonth() === today.getMonth()
    select(isTodaysMonth ? today : first)
  }

  const monthTitle = capitalize(`${MONTHS[selected.getMonth()]} ${selected.getFullYear()}`)

  return (
    <div className="relative flex h-full min-h-0 flex-col gap-4 px-8 pt-5 pb-6">
      <header className="flex shrink-0 items-center gap-3">
        <h1 className="flex-1 font-heading text-[30px] leading-[38px] font-bold">Calendario</h1>
        <button
          type="button"
          onClick={() => select(today)}
          disabled={isSameDay(selected, today)}
          className="h-11 rounded-md border-[1.5px] border-line-strong bg-surface px-4 text-label text-ink disabled:opacity-60"
        >
          Hoy
        </button>
        <div className="flex items-center">
          <button type="button" aria-label="Mes anterior" onClick={() => moveMonth(-1)} className="inline-flex size-11 items-center justify-center rounded-md hover:bg-muted">
            <BackIcon />
          </button>
          <h2 aria-live="polite" className="min-w-[180px] text-center font-heading text-section">
            {monthTitle}
          </h2>
          <button type="button" aria-label="Mes siguiente" onClick={() => moveMonth(1)} className="inline-flex size-11 items-center justify-center rounded-md hover:bg-muted">
            <ForwardIcon />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-6">
        <section aria-label={monthTitle} className="flex min-w-0 flex-1 flex-col gap-1.5 overflow-y-auto">
          <div aria-hidden="true" className="grid grid-cols-7 gap-1.5 text-caption font-bold text-ink-muted">
            {WEEK_HEADERS.map((name) => (
              <span key={name} className="px-2">
                {name}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {monthWeeks(selected)
              .flat()
              .map((date, i) =>
                date ? (
                  <DayCell
                    key={dateKey(date)}
                    date={date}
                    count={status === 'ready' ? (counts.get(dateKey(date)) ?? 0) : 0}
                    isToday={isSameDay(date, today)}
                    isSelected={isSameDay(date, selected)}
                    isPast={date < today}
                    onSelect={select}
                  />
                ) : (
                  <div key={`hueco-${i}`} />
                ),
              )}
          </div>
          <p className="flex items-center gap-2 pt-1 text-caption text-ink-muted">
            <span aria-hidden="true" className="flex gap-1">
              <span className="size-2 rounded-pill bg-primary" />
              <span className="size-2 rounded-pill bg-deposit" />
            </span>
            Cada punto es un pedido. Con más de {MAX_DOTS} se ve un +. En ámbar, los días con {BUSY_DAY} o más.
          </p>
        </section>

        <DayOrders day={selected} today={today} orders={orders} status={status} retry={retry} openId={openId} />
      </div>

      {openId && status === 'ready' && <OrderPanel key={openId} id={openId} onClose={() => navigate(pathFor(selected), { replace: true })} />}
    </div>
  )
}

type DayCellProps = {
  date: Date
  count: number
  isToday: boolean
  isSelected: boolean
  isPast: boolean
  onSelect: (date: Date) => void
}

function DayCell({ date, count, isToday, isSelected, isPast, onSelect }: DayCellProps) {
  const { dots, more, busy } = dayDots(count)
  const label = `${date.getDate()} de ${MONTHS[date.getMonth()]}${isToday ? ', hoy' : ''}, ${count === 0 ? 'sin pedidos' : pluralOrders(count)}`
  const frame = isSelected ? 'border-2 border-primary bg-primary-soft' : `border border-line ${isPast ? 'bg-canvas' : 'bg-surface'} hover:border-line-strong`
  const number = isToday ? 'bg-primary text-white font-bold' : isPast ? 'text-ink-muted' : 'text-ink font-bold'

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isSelected}
      onClick={() => onSelect(date)}
      className={`flex min-h-24 flex-col items-start justify-between rounded-md p-2 text-left ${frame}`}
    >
      <span className={`inline-flex size-7 items-center justify-center rounded-pill text-[15px] ${number}`}>{date.getDate()}</span>
      {count > 0 && (
        <span aria-hidden="true" className="flex h-3 items-center gap-1">
          {Array.from({ length: dots }, (_, i) => (
            <span key={i} className={`size-2 shrink-0 rounded-pill ${busy ? 'bg-deposit' : 'bg-primary'}`} />
          ))}
          {more && <span className={`text-label leading-3 font-bold ${busy ? 'text-deposit' : 'text-primary-ink'}`}>+</span>}
        </span>
      )}
    </button>
  )
}

type DayOrdersProps = {
  day: Date
  today: Date
  orders: Order[]
  status: 'loading' | 'ready' | 'error'
  retry: () => void
  openId?: string
}

/** La columna de la derecha: los pedidos del día elegido y el botón para agregar uno ese día. */
function DayOrders({ day, today, orders, status, retry, openId }: DayOrdersProps) {
  const { savingIds } = useOrders()
  const now = useNow()
  const dayOrders = ordersOnDay(orders, day)
  const remaining = remainingTotal(dayOrders)
  const isToday = isSameDay(day, today)
  const weekday = `${DAY_NAMES[day.getDay()]} ${day.getDate()}`
  const title = isToday ? `Hoy, ${weekday}` : capitalize(weekday)
  const caption = dayOrders.length === 0 ? 'Sin pedidos' : `${pluralOrders(dayOrders.length)} · ${remaining > 0 ? `falta cobrar ${formatPrice(remaining)}` : 'todo cobrado'}`

  return (
    <aside aria-label="Pedidos del día" className="flex w-[340px] shrink-0 flex-col overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex flex-col border-b border-line px-5 pt-4 pb-3">
        <h2 className="font-heading text-section">{title}</h2>
        {status === 'ready' && <span className="text-caption text-ink-muted">{caption}</span>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {status === 'loading' ? (
          <div role="status" aria-busy="true" className="flex flex-col gap-2 p-4">
            <p className="sr-only">Cargando los pedidos del día…</p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-md bg-muted" />
            ))}
          </div>
        ) : status === 'error' ? (
          <LoadError onRetry={retry} className="m-4" />
        ) : dayOrders.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
            <span aria-hidden="true" className="mb-1 inline-flex size-14 items-center justify-center rounded-pill bg-primary-soft text-primary-ink">
              <CalendarIcon size={26} />
            </span>
            <span className="font-bold">Día libre</span>
            <span className="text-caption text-ink-muted">No hay entregas este día.</span>
          </div>
        ) : (
          <ul>
            {dayOrders.map((order) => {
              const late = order.status === 'pending' && order.deliveryAt < now
              const selected = order.id === openId
              return (
                <li key={order.id}>
                  <Link
                    to={pathFor(day, order.id)}
                    replace
                    aria-current={selected ? 'true' : undefined}
                    className={`flex gap-3 border-b border-line px-5 py-3 text-ink no-underline ${selected ? 'bg-primary-soft shadow-[inset_3px_0_0_var(--color-primary)]' : 'hover:bg-canvas'} ${order.status === 'delivered' ? 'text-ink-muted' : ''}`}
                  >
                    <span className="flex w-[84px] shrink-0 flex-col whitespace-nowrap">
                      <span className={`text-label font-bold ${late ? 'text-unpaid' : ''}`}>{formatTime(order.deliveryAt)}</span>
                      <span className="text-caption text-ink-muted">{order.delivery.method === 'delivery' ? 'Domicilio' : 'En el local'}</span>
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                      <span className="max-w-full truncate font-bold">{order.customer.name}</span>
                      <span className="max-w-full truncate text-caption text-ink-muted">{describeOrder(order)}</span>
                      {savingIds.has(order.id) ? (
                        <span role="status" className="text-caption text-deposit">
                          Guardando…
                        </span>
                      ) : order.status === 'delivered' ? (
                        <span className="text-caption font-bold text-ink-muted">Entregado</span>
                      ) : (
                        <PaymentChip order={order} />
                      )}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-line px-5 py-3.5">
        <Link to={`/nuevo?dia=${dateKey(day)}`} className="flex h-12 items-center justify-center gap-2 rounded-md bg-primary font-bold text-white no-underline hover:bg-primary-hover">
          <PlusIcon size={20} strokeWidth={2.5} />
          {isToday ? 'Nuevo pedido para hoy' : `Nuevo pedido para el ${DAY_NAMES[day.getDay()]} ${day.getDate()}`}
        </Link>
      </div>
    </aside>
  )
}
