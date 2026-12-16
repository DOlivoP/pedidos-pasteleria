import { CheckIcon } from '../components/icons'
import { OrderList, OrderRow, SectionHeader } from '../components/OrderList'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { BackHeader } from '../components/ui'
import { useUnpaid } from '../store/useUnpaid'
import type { Order } from '../types/order'
import { addDays, formatShortDate, formatShortDay, formatTime, isSameDay, startOfDay } from '../utils/dates'
import { pluralOrders, remainingTotal } from '../utils/orders'
import { formatPrice } from '../utils/payments'
import { useNow } from '../utils/useNow'

/*
  Por cobrar: los pedidos pendientes que todavía deben dinero, de cualquier fecha. Se llega desde
  la tarjeta del Resumen. Los atrasados van primero porque ya debieron entregarse.
*/

export function UnpaidScreen() {
  const { unpaid, retry } = useUnpaid()
  const now = useNow()
  const today = startOfDay(now)
  const tomorrow = addDays(today, 1)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Por cobrar" fallback="/resumen" />
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        {unpaid.status === 'loading' ? (
          <ListSkeleton label="Cargando lo que falta por cobrar…" rows={4} />
        ) : unpaid.status === 'error' ? (
          <LoadError onRetry={retry} title="No pudimos cargar lo que falta por cobrar" message="Puede ser el internet. Vuelve a intentarlo en un momento." />
        ) : unpaid.orders.length === 0 ? (
          <StateMessage icon={<CheckIcon size={24} />} title="Nada por cobrar">
            Todos los pedidos pendientes ya están pagados.
          </StateMessage>
        ) : (
          <>
            <p className="text-label font-normal text-ink-muted">
              Faltan {formatPrice(unpaid.total)} de {pluralOrders(unpaid.orders.length)}. Se cobra al entregar.
            </p>
            <Group
              title="Atrasados"
              orders={unpaid.orders.filter((o) => o.deliveryAt < today)}
              leading={(o) => ({ top: formatShortDate(o.deliveryAt), bottom: formatTime(o.deliveryAt) })}
              alert
            />
            <Group title="Hoy" orders={unpaid.orders.filter((o) => isSameDay(o.deliveryAt, today))} leading={(o) => ({ top: 'Hoy', bottom: formatTime(o.deliveryAt) })} />
            <Group
              title="Próximos"
              orders={unpaid.orders.filter((o) => o.deliveryAt >= tomorrow)}
              leading={(o) => ({ top: formatShortDay(o.deliveryAt), bottom: formatTime(o.deliveryAt) })}
            />
          </>
        )}
      </main>
    </div>
  )
}

function Group({ title, orders, leading, alert }: { title: string; orders: Order[]; leading: (o: Order) => { top: string; bottom: string }; alert?: boolean }) {
  if (orders.length === 0) return null
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={title} caption={`${pluralOrders(orders.length)} · ${formatPrice(remainingTotal(orders))}`} />
      <OrderList>
        {orders.map((o) => (
          <OrderRow key={o.id} order={o} leading={leading(o)} leadingWidth="wide" tone={alert ? 'alert' : 'normal'} />
        ))}
      </OrderList>
    </section>
  )
}
