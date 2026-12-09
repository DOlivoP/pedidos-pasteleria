import { useMemo, useRef, useState, type ReactNode } from 'react'
import { BottomNav } from '../components/BottomNav'
import { BackIcon, ChevronDownIcon, ForwardIcon, PlusIcon } from '../components/icons'
import { Link } from '../components/Link'
import { OrderList, OrderRow, SectionHeader } from '../components/OrderList'
import { SearchButton } from '../components/ui'
import { navigate } from '../router'
import { useOrders } from '../store/context'
import { addDays, capitalize, DAY_INITIALS, DAY_NAMES, dateKey, formatLongDate, isSameDay, MONTHS, parseDateKey, startOfDay } from '../utils/dates'
import { ordersOnDay, pluralOrders, remainingTotal } from '../utils/orders'
import { formatPrice } from '../utils/payments'
import { useNow } from '../utils/useNow'

export function CalendarScreen({ day }: { day?: string }) {
  const { orders } = useOrders()
  const now = useNow()
  const today = startOfDay(now)
  const selected = (day && parseDateKey(day)) || today
  const [collapsed, setCollapsed] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Cuántos pedidos hay cada día, para el globito rosa.
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const o of orders) {
      if (o.status === 'cancelled') continue
      const key = dateKey(o.deliveryAt)
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [orders])

  const select = (date: Date) => {
    navigate(`/calendario?dia=${dateKey(date)}`, { replace: true })
    scrollRef.current?.scrollTo({ top: 0 })
  }

  const moveMonth = (delta: number) => {
    const first = new Date(selected.getFullYear(), selected.getMonth() + delta, 1)
    const sameMonthAsToday = first.getFullYear() === today.getFullYear() && first.getMonth() === today.getMonth()
    select(sameMonthAsToday ? today : first)
  }

  const expand = () => {
    setCollapsed(false)
    scrollRef.current?.scrollTo({ top: 0 })
  }

  const dayOrders = ordersOnDay(orders, selected)
  const remaining = remainingTotal(dayOrders)
  const monthTitle = capitalize(`${MONTHS[selected.getMonth()]} ${selected.getFullYear()}`)
  const isToday = isSameDay(selected, today)
  const cellProps = (date: Date) => ({
    date,
    count: counts.get(dateKey(date)) ?? 0,
    isToday: isSameDay(date, today),
    isSelected: isSameDay(date, selected),
    isPast: date < today,
    onSelect: select,
  })

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center px-4 pt-4">
        <h1 className="font-titulos text-titulo-pantalla">Calendario</h1>
        <SearchButton />
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-1.5">
        <section aria-label={monthTitle} className="flex shrink-0 flex-col gap-0.5 rounded-lg border border-borde bg-superficie px-2 pt-1 pb-2.5">
          {collapsed ? (
            <>
              <div className="flex items-center justify-between">
                <NavButton label="Semana anterior" onClick={() => select(addDays(selected, -7))} icon={<BackIcon />} />
                <button type="button" onClick={expand} aria-label="Ver el mes completo" className="inline-flex h-12 items-center gap-1 px-2 font-titulos text-titulo-seccion">
                  {monthTitle}
                  <ChevronDownIcon size={20} />
                </button>
                <NavButton label="Semana siguiente" onClick={() => select(addDays(selected, 7))} icon={<ForwardIcon />} />
              </div>
              <WeekdayHeader />
              <div className="flex gap-0.5">
                {Array.from({ length: 7 }, (_, i) => addDays(selected, i - selected.getDay())).map((date) => (
                  <DayCell key={dateKey(date)} {...cellProps(date)} />
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <NavButton label="Mes anterior" onClick={() => moveMonth(-1)} icon={<BackIcon />} />
                <h2 className="font-titulos text-titulo-seccion">{monthTitle}</h2>
                <NavButton label="Mes siguiente" onClick={() => moveMonth(1)} icon={<ForwardIcon />} />
              </div>
              <WeekdayHeader />
              {monthWeeks(selected).map((week, i) => (
                <div key={i} className="flex gap-0.5">
                  {week.map((date, j) => (date ? <DayCell key={j} {...cellProps(date)} /> : <div key={j} className="h-11 flex-1 basis-0" />))}
                </div>
              ))}
            </>
          )}
        </section>

        <div
          ref={scrollRef}
          onScroll={(e) => {
            if (!collapsed && e.currentTarget.scrollTop > 24) setCollapsed(true)
          }}
          className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-4 *:shrink-0"
        >
          <SectionHeader
            title={capitalize(formatLongDate(selected))}
            caption={dayOrders.length === 0 ? 'Sin pedidos' : `${pluralOrders(dayOrders.length)} · ${remaining > 0 ? `falta ${formatPrice(remaining)}` : 'todo cobrado'}`}
          />
          {dayOrders.length > 0 ? (
            <OrderList>
              {dayOrders.map((o) => (
                <OrderRow key={o.id} order={o} tone={o.status === 'delivered' ? 'muted' : 'normal'} />
              ))}
            </OrderList>
          ) : (
            <p className="rounded-lg border border-borde bg-superficie px-4 py-6 text-center text-tinta-suave">No hay entregas este día.</p>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-borde bg-superficie px-4 py-2">
        <Link
          to={`/nuevo?dia=${dateKey(selected)}`}
          className="flex h-13 items-center justify-center gap-2 rounded-md bg-rosa-fuerte font-bold text-white no-underline"
        >
          <PlusIcon size={20} strokeWidth={2.5} />
          {isToday ? 'Nuevo pedido para hoy' : `Nuevo pedido para el ${DAY_NAMES[selected.getDay()]} ${selected.getDate()}`}
        </Link>
      </div>
      <BottomNav active="calendar" />
    </div>
  )
}

/** Las semanas del mes, con huecos (null) antes del día 1 y después del último. */
function monthWeeks(date: Date): (Date | null)[][] {
  const year = date.getFullYear()
  const month = date.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (Date | null)[] = Array.from({ length: new Date(year, month, 1).getDay() }, () => null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d))
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
}

function WeekdayHeader() {
  return (
    <div className="flex gap-0.5" aria-hidden="true">
      {DAY_INITIALS.map((d, i) => (
        <div key={i} className="flex-1 basis-0 text-center text-detalle leading-5 font-bold text-dorado-oscuro">
          {d}
        </div>
      ))}
    </div>
  )
}

function NavButton({ label, onClick, icon }: { label: string; onClick: () => void; icon: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="inline-flex size-12 items-center justify-center text-tinta">
      {icon}
    </button>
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
  const label = `${date.getDate()} de ${MONTHS[date.getMonth()]}, ${count === 0 ? 'sin pedidos' : pluralOrders(count)}`
  const color = isSelected ? 'bg-tinta text-white' : isPast || count === 0 ? 'text-tinta-suave' : 'text-tinta'
  const border = isToday && !isSelected ? 'border-borde-control' : 'border-transparent'
  const badge = isPast && !isSelected ? 'bg-gris-suave text-tinta-suave' : 'bg-rosa-suave text-tinta'

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isSelected}
      onClick={() => onSelect(date)}
      className={`flex h-11 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-px rounded-[12px] border-[1.5px] p-0 text-[15px] leading-5 ${count > 0 ? 'font-bold' : 'font-normal'} ${color} ${border}`}
    >
      {date.getDate()}
      {count > 0 ? (
        <span className={`inline-flex h-[18px] min-w-[22px] items-center justify-center rounded-pill px-1 text-detalle font-extrabold ${badge}`}>{count}</span>
      ) : (
        <span className="h-[18px]" />
      )}
    </button>
  )
}
