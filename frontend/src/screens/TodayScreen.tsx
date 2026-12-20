import { useState } from 'react'
import { BottomNav } from '../components/BottomNav'
import { CalendarIcon, PinIcon, PlusIcon, StoreIcon } from '../components/icons'
import { Link } from '../components/Link'
import { LogoBadge } from '../components/Logo'
import { OrderList, OrderRow, SectionHeader } from '../components/OrderList'
import { PaymentChip } from '../components/PaymentChip'
import { LoadError, StateMessage } from '../components/states'
import { SearchButton } from '../components/ui'
import { useOrders } from '../store/context'
import type { Order } from '../types/order'
import { addDays, capitalize, formatLongDate, formatTime, relativeDay, startOfDay } from '../utils/dates'
import { byDeliveryTime, describeOrder, ordersOnDay, pluralOrders, remainingTotal } from '../utils/orders'
import { formatPrice, getPaymentSummary } from '../utils/payments'
import { useNow } from '../utils/useNow'

type Filter = 'pending' | 'unpaid' | 'delivered'

export function TodayScreen() {
  const { orders, status, retry } = useOrders()
  const now = useNow()
  const [filter, setFilter] = useState<Filter>('pending')

  const todays = ordersOnDay(orders, now)
  const pending = todays.filter((o) => o.status === 'pending')
  const delivered = todays.filter((o) => o.status === 'delivered')
  const toCollect = todays.filter((o) => getPaymentSummary(o).remaining > 0)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 px-4 pt-5">
        {/* En computadora Ajustes está en la barra lateral, junto al logo. */}
        <Link to="/ajustes" aria-label="Ajustes" className="-m-1 shrink-0 rounded-md p-1 lg:hidden">
          <LogoBadge />
        </Link>
        <div className="flex min-w-0 flex-col">
          <h1 className="font-heading text-title">Pedidos de hoy</h1>
          <div className="text-label font-normal text-ink-muted">{capitalize(formatLongDate(now))}</div>
        </div>
        <SearchButton />
      </header>

      <div className="relative min-h-0 flex-1">
        <main className="flex h-full flex-col gap-4 overflow-y-auto px-4 pt-3 pb-24 *:shrink-0">
          {status === 'loading' ? (
            <TodaySkeleton />
          ) : status === 'error' ? (
            <LoadError onRetry={retry} className="mt-10" />
          ) : todays.length === 0 ? (
            <EmptyToday orders={orders} now={now} />
          ) : (
            <>
              <div className="flex gap-2">
                <Stat label="Por entregar" value={String(pending.length)} />
                <Stat label="Entregados" value={String(delivered.length)} />
                <Stat label="Por cobrar" value={formatPrice(remainingTotal(todays))} />
              </div>

              <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label="Mostrar">
                <FilterChip label={`Pendientes ${pending.length}`} selected={filter === 'pending'} onClick={() => setFilter('pending')} />
                <FilterChip label={`Por cobrar ${toCollect.length}`} selected={filter === 'unpaid'} onClick={() => setFilter('unpaid')} />
                <FilterChip label={`Entregados ${delivered.length}`} selected={filter === 'delivered'} onClick={() => setFilter('delivered')} />
              </div>

              {filter === 'pending' && <PendingView pending={pending} now={now} />}

              {filter === 'unpaid' && (
                <Section title="Por cobrar" caption={`${pluralOrders(toCollect.length)} · ${formatPrice(remainingTotal(toCollect))}`} orders={toCollect} empty="Todos los pedidos de hoy están pagados." />
              )}

              {filter === 'delivered' && <Section title="Entregados" caption={pluralOrders(delivered.length)} orders={delivered} empty="Todavía no has entregado pedidos hoy." muted />}
            </>
          )}
        </main>

        {status !== 'error' && <Link
          to="/nuevo"
          className="absolute right-4 bottom-4 inline-flex h-14 items-center gap-2 rounded-lg bg-primary pr-6 pl-5 font-bold text-white no-underline shadow-[0_4px_12px_rgba(17,24,39,0.18)] active:bg-primary-hover lg:hidden"
        >
          <PlusIcon />
          Nuevo pedido
        </Link>}
      </div>

      <BottomNav active="today" />
    </div>
  )
}

function PendingView({ pending, now }: { pending: Order[]; now: Date }) {
  const overdue = pending.filter((o) => o.deliveryAt < now)
  const [next, ...later] = pending.filter((o) => o.deliveryAt >= now)

  if (pending.length === 0) {
    return <Notice>Ya entregaste todos los pedidos de hoy.</Notice>
  }

  return (
    <>
      {overdue.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionHeader title="Atrasados" tone="alert" caption={pluralOrders(overdue.length)} />
          <OrderList tone="alert">
            {overdue.map((o) => (
              <OrderRow key={o.id} order={o} tone="alert" />
            ))}
          </OrderList>
        </section>
      )}

      {next && (
        <section className="flex flex-col gap-2">
          <SectionHeader title="Próxima entrega" />
          <NextOrderCard order={next} />
        </section>
      )}

      {later.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionHeader title="Más tarde" caption={pluralOrders(later.length)} />
          <OrderList>
            {later.map((o) => (
              <OrderRow key={o.id} order={o} />
            ))}
          </OrderList>
        </section>
      )}
    </>
  )
}

function NextOrderCard({ order }: { order: Order }) {
  return (
    <Link
      to={`/pedido/${encodeURIComponent(order.id)}`}
      className="flex flex-col gap-1 rounded-lg border-2 border-primary bg-surface px-4 py-3.5 text-ink no-underline"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-amount whitespace-nowrap">{formatTime(order.deliveryAt)}</span>
        <PaymentChip order={order} size="md" variant="long" />
      </div>
      <div className="font-bold">{order.customer.name}</div>
      <div>{describeOrder(order)}</div>
      <div className="flex items-center gap-1 text-caption text-ink-muted">
        <span className="inline-flex text-ink-muted">{order.delivery.method === 'delivery' ? <PinIcon size={14} /> : <StoreIcon size={14} />}</span>
        {order.delivery.method === 'delivery' ? order.delivery.address : 'Recoge en el local'}
      </div>
    </Link>
  )
}

function Section({ title, caption, orders, empty, muted }: { title: string; caption: string; orders: Order[]; empty: string; muted?: boolean }) {
  if (orders.length === 0) return <Notice>{empty}</Notice>
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={title} caption={caption} />
      <OrderList>
        {[...orders].sort(byDeliveryTime).map((o) => (
          <OrderRow key={o.id} order={o} tone={muted ? 'muted' : 'normal'} />
        ))}
      </OrderList>
    </section>
  )
}

function EmptyToday({ orders, now }: { orders: Order[]; now: Date }) {
  const tomorrow = addDays(startOfDay(now), 1)
  const next = orders.filter((o) => o.status === 'pending' && o.deliveryAt >= tomorrow).sort(byDeliveryTime)[0]

  return (
    <StateMessage
      icon={<CalendarIcon size={24} />}
      title="Hoy no hay entregas"
      className="mt-10"
      action={
        <Link to="/calendario" replace className="mt-1 inline-flex h-12 items-center rounded-md border-[1.5px] border-line-strong px-5 text-label text-ink no-underline">
          Ver el calendario
        </Link>
      }
    >
      {next ? `El siguiente pedido es ${relativeDay(next.deliveryAt, now)} a las ${formatTime(next.deliveryAt)}` /* la hora ya termina en "m." */ : 'No tienes pedidos próximos.'}
    </StateMessage>
  )
}


function TodaySkeleton() {
  const block = 'animate-pulse rounded-md bg-muted'
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-4">
      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`h-[60px] flex-1 ${block}`} />
        ))}
      </div>
      <p className="text-center text-label font-normal text-ink-muted">Cargando los pedidos de hoy…</p>
      <div className={`h-[120px] rounded-lg ${block}`} />
      <div className={`h-[256px] rounded-lg ${block}`} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 flex-1 basis-0 rounded-md border border-line bg-surface px-3 py-2">
      <div className="text-caption text-ink-muted">{label}</div>
      <div className="truncate text-xl leading-[26px] font-bold">{value}</div>
    </div>
  )
}

function FilterChip({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`h-10 shrink-0 rounded-md px-3 text-label whitespace-nowrap text-ink ${selected ? 'border-2 border-primary bg-primary-soft' : 'border-[1.5px] border-line-strong bg-surface'}`}
    >
      {label}
    </button>
  )
}

function Notice({ children }: { children: string }) {
  return <p className="rounded-lg border border-line bg-surface px-4 py-6 text-center text-ink-muted">{children}</p>
}
