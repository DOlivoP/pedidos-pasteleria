import type { ReactNode } from 'react'
import type { Order } from '../types/order'
import { formatTimeParts } from '../utils/dates'
import { describeOrder } from '../utils/orders'
import { useOrders } from '../store/context'
import { Link } from './Link'
import { PaymentChip } from './PaymentChip'

export function SectionHeader({ title, caption, tone = 'normal' }: { title: string; caption?: string; tone?: 'normal' | 'alert' }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className={`font-heading text-section ${tone === 'alert' ? 'text-unpaid' : ''}`}>{title}</h2>
      {caption && <span className="shrink-0 text-right text-caption text-ink-muted">{caption}</span>}
    </div>
  )
}

/** La tarjeta blanca que agrupa filas de pedidos. */
export function OrderList({ children, tone = 'normal' }: { children: ReactNode; tone?: 'normal' | 'alert' }) {
  const border = tone === 'alert' ? 'border-[1.5px] border-unpaid' : 'border border-line'
  return <div className={`overflow-hidden rounded-lg bg-surface ${border}`}>{children}</div>
}

type OrderRowProps = {
  order: Order
  /** Lo que va a la izquierda. Por defecto, la hora de entrega. */
  leading?: { top: string; bottom: string }
  leadingWidth?: 'normal' | 'wide'
  tone?: 'normal' | 'alert' | 'muted'
  name?: ReactNode
}

export function OrderRow({ order, leading, leadingWidth = 'normal', tone = 'normal', name }: OrderRowProps) {
  const { savingIds } = useOrders()
  const time = formatTimeParts(order.deliveryAt)
  const top = leading?.top ?? time.time
  const bottom = leading?.bottom ?? time.period

  return (
    <Link
      to={`/pedido/${encodeURIComponent(order.id)}`}
      className={`flex min-h-16 items-center gap-3 border-b border-line py-2 pr-3 pl-4 no-underline last:border-b-0 ${tone === 'muted' ? 'text-ink-muted' : 'text-ink'}`}
    >
      <div className={`shrink-0 ${leadingWidth === 'wide' ? 'w-[78px] whitespace-nowrap' : 'w-[52px]'}`}>
        <div className={`text-base leading-[22px] font-bold ${tone === 'alert' ? 'text-unpaid' : ''}`}>{top}</div>
        <div className="text-caption leading-4 text-ink-muted">{bottom}</div>
      </div>
      <div className="min-w-0 grow">
        <div className="truncate font-bold">{name ?? order.customer.name}</div>
        {savingIds.has(order.id) ? (
          <div role="status" className="text-label text-deposit">
            Guardando…
          </div>
        ) : (
          <div className="truncate text-label font-normal text-ink-muted">{describeOrder(order)}</div>
        )}
      </div>
      {order.status === 'cancelled' ? (
        <span className="shrink-0 text-caption font-bold text-ink-muted">Cancelado</span>
      ) : (
        <PaymentChip order={order} />
      )}
    </Link>
  )
}
