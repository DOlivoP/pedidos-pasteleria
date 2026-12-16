import { useState, type FormEvent } from 'react'
import { CalendarIcon, ForwardIcon, SearchIcon } from '../components/icons'
import { Link } from '../components/Link'
import { OrderPanel } from '../components/OrderPanel'
import { PaymentChip } from '../components/PaymentChip'
import { LoadError, StateMessage } from '../components/states'
import { inputClass } from '../components/ui'
import { navigate } from '../router'
import { useOrders } from '../store/context'
import type { Order } from '../types/order'
import { addDays, capitalize, formatLongDate, formatTime, relativeDay, startOfDay } from '../utils/dates'
import { todayGroups, upcomingGroups, UPCOMING_DAYS, type OrderGroup } from '../utils/orderGroups'
import { byDeliveryTime, describeOrder, ordersOnDay, pluralOrders, remainingTotal } from '../utils/orders'
import { formatPrice } from '../utils/payments'
import { useNow } from '../utils/useNow'

type View = 'today' | 'next'

/** La dirección de esta pantalla con su pestaña y, si hay, el pedido abierto en el panel. */
function pathFor(view: View, orderId?: string): string {
  const params = new URLSearchParams()
  if (view === 'next') params.set('vista', 'proximos')
  if (orderId) params.set('pedido', orderId)
  const query = params.toString()
  return query ? `/?${query}` : '/'
}

/**
 * Los pedidos en computadora: una tabla con dos pestañas, Hoy y Próximos, y el detalle del
 * pedido elegido en un panel a la derecha, sin perder la lista. En el celular esta pantalla
 * es TodayScreen.
 */
export function OrdersDeskScreen({ view: routeView, openId }: { view?: 'next'; openId?: string }) {
  const { orders, status, retry } = useOrders()
  const now = useNow()
  const view: View = routeView ?? 'today'

  const todays = ordersOnDay(orders, now)
  const today = todayGroups(orders, now)
  const upcoming = upcomingGroups(orders, now)
  const groups = view === 'today' ? today : upcoming
  const upcomingCount = upcoming.reduce((sum, g) => sum + g.orders.length, 0)
  const toDeliver = todays.filter((o) => o.status === 'pending').length

  const summary =
    view === 'today'
      ? todays.length === 0
        ? 'Sin entregas hoy'
        : `${todays.length === 1 ? '1 entrega' : `${todays.length} entregas`} · faltan ${toDeliver} · ${formatPrice(remainingTotal(todays))} por cobrar`
      : `${pluralOrders(upcomingCount)} en los próximos ${UPCOMING_DAYS} días`

  // Cambiar de pedido o de pestaña reemplaza la dirección: el botón de regresar sale de Pedidos.
  const open = (orderId: string) => navigate(pathFor(view, orderId), { replace: true })
  const close = () => navigate(pathFor(view), { replace: true })

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-8 pt-5 pb-8 *:shrink-0">
        <header className="flex items-end gap-4">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-caption text-ink-muted">{capitalize(formatLongDate(now))}</span>
            <h1 className="font-heading text-[30px] leading-[38px] font-bold">Pedidos</h1>
          </div>
          <SearchBox />
        </header>

        <div className="flex items-center justify-between gap-4 border-b border-line">
          <div role="tablist" aria-label="Qué pedidos ver" className="flex gap-1">
            <Tab label={`Hoy · ${todays.length}`} selected={view === 'today'} onSelect={() => navigate(pathFor('today'), { replace: true })} />
            <Tab label={`Próximos · ${upcomingCount}`} selected={view === 'next'} onSelect={() => navigate(pathFor('next'), { replace: true })} />
          </div>
          {status === 'ready' && <span className="text-caption whitespace-nowrap text-ink-muted">{summary}</span>}
        </div>

        {status === 'loading' ? (
          <TableSkeleton />
        ) : status === 'error' ? (
          <LoadError onRetry={retry} className="mt-6" />
        ) : groups.length === 0 ? (
          view === 'today' ? (
            <EmptyToday orders={orders} now={now} onShowNext={() => navigate(pathFor('next'), { replace: true })} />
          ) : (
            <StateMessage icon={<CalendarIcon size={24} />} title={`No hay pedidos en los próximos ${UPCOMING_DAYS} días`} className="mt-6">
              Los pedidos nuevos aparecen aquí en cuanto se registran.
            </StateMessage>
          )
        ) : (
          <OrdersTable groups={groups} view={view} openId={openId} onOpen={open} />
        )}
      </main>

      {openId && status === 'ready' && <OrderPanel key={openId} id={openId} onClose={close} />}
    </div>
  )
}

/** Busca con Enter y lleva a la pantalla de búsqueda, que busca en todos los pedidos. */
function SearchBox() {
  const [query, setQuery] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const q = query.trim()
    navigate(q ? `/buscar?q=${encodeURIComponent(q)}` : '/buscar')
  }
  return (
    <form role="search" onSubmit={submit} className="relative w-[360px] max-w-[45%]">
      <span className="pointer-events-none absolute top-3.5 left-3 text-ink-muted">
        <SearchIcon />
      </span>
      <input
        type="search"
        aria-label="Buscar por cliente o teléfono"
        placeholder="Buscar por cliente o teléfono"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className={`${inputClass} pl-11`}
      />
    </form>
  )
}

function Tab({ label, selected, onSelect }: { label: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onSelect}
      className={`-mb-px min-h-11 border-b-[3px] px-4 ${selected ? 'border-primary font-bold text-primary-ink' : 'border-transparent font-medium text-ink-muted'}`}
    >
      {label}
    </button>
  )
}

const COLUMNS = 'w-[128px]'

function OrdersTable({ groups, view, openId, onOpen }: { groups: OrderGroup[]; view: View; openId?: string; onOpen: (id: string) => void }) {
  return (
    <table className="w-full table-fixed border-separate border-spacing-0 overflow-hidden rounded-lg border border-line bg-surface">
      <caption className="sr-only">{view === 'today' ? 'Pedidos de hoy' : 'Próximos pedidos'}</caption>
      <thead>
        <tr className="bg-muted text-left text-caption text-ink-muted">
          <th scope="col" className={`${COLUMNS} py-2.5 pl-4 font-bold`}>
            Entrega
          </th>
          <th scope="col" className="py-2.5 pl-4 font-bold">
            Cliente
          </th>
          <th scope="col" className="w-[38%] py-2.5 pl-4 font-bold">
            Productos
          </th>
          <th scope="col" className="w-[216px] py-2.5 pl-4 font-bold">
            Pago
          </th>
          <th scope="col" className="w-10">
            <span className="sr-only">Abrir</span>
          </th>
        </tr>
      </thead>
      {groups.map((group) => (
        <tbody key={group.key}>
          <tr>
            <th scope="colgroup" colSpan={5} className="border-t border-line bg-canvas px-4 pt-3.5 pb-1.5 text-left">
              <span className={`text-caption font-bold tracking-wide uppercase ${group.alert ? 'text-unpaid' : 'text-ink-muted'}`}>{group.title}</span>
              <span className="ml-2 text-caption font-normal text-ink-muted">{pluralOrders(group.orders.length)}</span>
            </th>
          </tr>
          {group.orders.map((order) => (
            <OrderTableRow key={order.id} order={order} late={!!group.alert} to={pathFor(view, order.id)} selected={order.id === openId} onOpen={onOpen} />
          ))}
        </tbody>
      ))}
    </table>
  )
}

/**
 * Toda la fila abre el pedido con el mouse. Para el teclado y los lectores de pantalla, el
 * nombre del cliente es un link: así cada fila se alcanza con Tab y se anuncia con su nombre.
 */
function OrderTableRow({ order, late, to, selected, onOpen }: { order: Order; late: boolean; to: string; selected: boolean; onOpen: (id: string) => void }) {
  const { savingIds } = useOrders()
  const cell = 'border-t border-line py-2 pl-4 align-middle'

  return (
    <tr onClick={() => onOpen(order.id)} className={`cursor-pointer ${selected ? 'bg-primary-soft shadow-[inset_3px_0_0_var(--color-primary)]' : 'hover:bg-canvas'}`}>
      <td className={cell}>
        <div className={`font-bold ${late ? 'text-unpaid' : ''}`}>{formatTime(order.deliveryAt)}</div>
        <div className="text-caption text-ink-muted">{order.delivery.method === 'delivery' ? 'Domicilio' : 'Recoge en el local'}</div>
      </td>
      <td className={`${cell} min-w-0`}>
        <Link
          to={to}
          replace
          aria-current={selected ? 'true' : undefined}
          className="block truncate font-bold text-ink no-underline"
        >
          {order.customer.name}
        </Link>
        {savingIds.has(order.id) && (
          <div role="status" className="text-caption text-deposit">
            Guardando…
          </div>
        )}
      </td>
      <td className={`${cell} truncate`}>{describeOrder(order)}</td>
      <td className={cell}>
        <PaymentChip order={order} variant="long" />
      </td>
      <td className={`${cell} pr-3 text-line-strong`}>
        <ForwardIcon size={18} />
      </td>
    </tr>
  )
}

function EmptyToday({ orders, now, onShowNext }: { orders: Order[]; now: Date; onShowNext: () => void }) {
  const tomorrow = addDays(startOfDay(now), 1)
  const next = orders.filter((o) => o.status === 'pending' && o.deliveryAt >= tomorrow).sort(byDeliveryTime)[0]
  return (
    <StateMessage
      icon={<CalendarIcon size={24} />}
      title="Hoy no hay entregas"
      className="mt-6"
      action={
        next && (
          <button type="button" onClick={onShowNext} className="mt-1 h-12 rounded-md border-[1.5px] border-primary px-5 text-label text-primary-ink">
            Ver próximos pedidos
          </button>
        )
      }
    >
      {next ? `El siguiente es ${relativeDay(next.deliveryAt, now)} a las ${formatTime(next.deliveryAt)}, de ${next.customer.name}.` : 'Todavía no hay pedidos próximos.'}
    </StateMessage>
  )
}

function TableSkeleton() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-2">
      <p className="sr-only">Cargando los pedidos…</p>
      <div className="h-10 animate-pulse rounded-md bg-muted" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="h-16 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  )
}
