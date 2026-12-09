import { useState } from 'react'
import { BottomNav } from '../components/BottomNav'
import { AlertIcon, CalendarIcon, CloudOffIcon, PinIcon, PlusIcon, StoreIcon } from '../components/icons'
import { Link } from '../components/Link'
import { LogoBadge } from '../components/Logo'
import { OrderList, OrderRow, SectionHeader } from '../components/OrderList'
import { PaymentChip } from '../components/PaymentChip'
import { SearchButton } from '../components/ui'
import { useOrders, useSession } from '../store/context'
import { useOnline } from '../utils/useOnline'
import type { Order } from '../types/order'
import { addDays, capitalize, formatLongDate, formatTime, relativeDay, startOfDay } from '../utils/dates'
import { byDeliveryTime, describeOrder, ordersOnDay, pluralOrders, remainingTotal } from '../utils/orders'
import { formatPrice, getPaymentSummary } from '../utils/payments'
import { useNow } from '../utils/useNow'

type Filter = 'pending' | 'unpaid' | 'delivered'

export function TodayScreen() {
  const { orders, status, retry } = useOrders()
  const { mode } = useSession()
  const online = useOnline()
  const now = useNow()
  const [filter, setFilter] = useState<Filter>('pending')

  const todays = ordersOnDay(orders, now)
  const pending = todays.filter((o) => o.status === 'pending')
  const delivered = todays.filter((o) => o.status === 'delivered')
  const toCollect = todays.filter((o) => getPaymentSummary(o).remaining > 0)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 px-4 pt-5">
        <LogoBadge />
        <div className="flex min-w-0 flex-col">
          <h1 className="font-titulos text-titulo-pantalla">Pedidos de hoy</h1>
          <div className="text-etiqueta font-normal text-tinta-suave">{capitalize(formatLongDate(now))}</div>
        </div>
        <SearchButton />
      </header>

      <div className="relative min-h-0 flex-1">
        <main className="flex h-full flex-col gap-4 overflow-y-auto px-4 pt-3 pb-24 *:shrink-0">
          {mode === 'firebase' && !online && <OfflineBanner />}
          {status === 'loading' ? (
            <TodaySkeleton />
          ) : status === 'error' ? (
            <LoadError onRetry={retry} />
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
                <Section title="Por cobrar" caption={`${pluralOrders(toCollect.length)} · ${formatPrice(remainingTotal(toCollect))}`} orders={toCollect} empty="Todo lo de hoy ya está pagado." />
              )}

              {filter === 'delivered' && <Section title="Entregados" caption={pluralOrders(delivered.length)} orders={delivered} empty="Todavía no se entrega nada hoy." muted />}
            </>
          )}
        </main>

        {status !== 'error' && <Link
          to="/nuevo"
          className="absolute right-4 bottom-4 inline-flex h-14 items-center gap-2 rounded-pill bg-rosa-fuerte pr-6 pl-5 font-bold text-white no-underline shadow-[0_4px_14px_rgba(46,48,49,0.25)]"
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
    return <Notice>Ya se entregó todo lo de hoy.</Notice>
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
          <SectionHeader title="Después" caption={pluralOrders(later.length)} />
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
      className="flex flex-col gap-1 rounded-lg border-2 border-rosa-fuerte bg-superficie px-4 py-3.5 text-tinta no-underline"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-monto whitespace-nowrap">{formatTime(order.deliveryAt)}</span>
        <PaymentChip order={order} size="md" variant="long" />
      </div>
      <div className="font-bold">{order.customer.name}</div>
      <div>{describeOrder(order)}</div>
      <div className="flex items-center gap-1 text-detalle text-tinta-suave">
        <span className="inline-flex text-dorado-icono">{order.delivery.method === 'delivery' ? <PinIcon size={14} /> : <StoreIcon size={14} />}</span>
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
    <div className="mt-10 flex flex-col items-center gap-3 rounded-lg border border-borde bg-superficie px-6 py-8 text-center">
      <span className="inline-flex size-14 items-center justify-center rounded-pill bg-rosa-suave text-rosa-fuerte">
        <CalendarIcon size={28} />
      </span>
      <h2 className="font-titulos text-titulo-seccion">Hoy no hay entregas</h2>
      <p className="text-tinta-suave">
        {next ? `El siguiente pedido es ${relativeDay(next.deliveryAt, now)} a las ${formatTime(next.deliveryAt)}` /* la hora ya termina en "m." */ : 'Todavía no hay pedidos próximos.'}
      </p>
      <Link to="/calendario" replace className="mt-1 inline-flex h-12 items-center rounded-md border-[1.5px] border-borde-control px-5 text-etiqueta text-tinta no-underline">
        Ver el calendario
      </Link>
    </div>
  )
}

function OfflineBanner() {
  return (
    <div role="status" className="flex items-start gap-3 rounded-md bg-anticipo-fondo px-4 py-3 text-anticipo">
      <span className="inline-flex pt-0.5">
        <CloudOffIcon size={20} />
      </span>
      <div>
        <div className="font-bold">Sin conexión</div>
        <div className="text-etiqueta font-normal">Puedes seguir trabajando. Lo que registres se guarda en cuanto vuelva el internet.</div>
      </div>
    </div>
  )
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mt-10 flex flex-col items-center gap-3 rounded-lg border border-borde bg-superficie px-6 py-8 text-center">
      <span className="inline-flex size-14 items-center justify-center rounded-pill bg-sin-pago-fondo text-sin-pago">
        <AlertIcon size={28} />
      </span>
      <h2 className="font-titulos text-titulo-seccion">No pudimos cargar los pedidos</h2>
      <p className="text-tinta-suave">Puede ser el internet. Tus pedidos están guardados, no se perdió nada.</p>
      <button type="button" onClick={onRetry} className="mt-1 h-12 rounded-md bg-rosa-fuerte px-6 font-bold text-white">
        Intentar de nuevo
      </button>
    </div>
  )
}

function TodaySkeleton() {
  const block = 'animate-pulse rounded-md bg-superficie/70'
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`h-[60px] flex-1 ${block}`} />
        ))}
      </div>
      <p className="text-center text-etiqueta font-normal text-tinta-suave">Cargando los pedidos de hoy…</p>
      <div className={`h-[120px] rounded-lg ${block}`} />
      <div className={`h-[256px] rounded-lg ${block}`} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 flex-1 basis-0 rounded-md border border-borde bg-superficie px-3 py-2">
      <div className="text-detalle text-tinta-suave">{label}</div>
      <div className="truncate text-xl leading-[26px] font-extrabold">{value}</div>
    </div>
  )
}

function FilterChip({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`h-10 shrink-0 rounded-pill px-3 text-etiqueta whitespace-nowrap text-tinta ${selected ? 'border-2 border-rosa-fuerte bg-rosa-suave' : 'border-[1.5px] border-borde-control bg-superficie'}`}
    >
      {label}
    </button>
  )
}

function Notice({ children }: { children: string }) {
  return <p className="rounded-lg border border-borde bg-superficie px-4 py-6 text-center text-tinta-suave">{children}</p>
}
