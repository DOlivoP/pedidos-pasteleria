import type { ReactNode } from 'react'
import type { Order } from '../types/order'
import { formatTimeParts } from '../utils/dates'
import { describeOrder } from '../utils/orders'
import { useOrders } from '../store/context'
import { CloudOffIcon } from './icons'
import { Link } from './Link'
import { PaymentChip } from './PaymentChip'

export function SectionHeader({ title, caption, tone = 'normal' }: { title: string; caption?: string; tone?: 'normal' | 'alert' }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className={`font-titulos text-titulo-seccion ${tone === 'alert' ? 'text-sin-pago' : ''}`}>{title}</h2>
      {caption && <span className="shrink-0 text-right text-detalle text-tinta-suave">{caption}</span>}
    </div>
  )
}

/** La tarjeta blanca que agrupa filas de pedidos. */
export function OrderList({ children, tone = 'normal' }: { children: ReactNode; tone?: 'normal' | 'alert' }) {
  const border = tone === 'alert' ? 'border-[1.5px] border-sin-pago' : 'border border-borde'
  return <div className={`overflow-hidden rounded-lg bg-superficie ${border}`}>{children}</div>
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
  const { unsyncedIds } = useOrders()
  const time = formatTimeParts(order.deliveryAt)
  const top = leading?.top ?? time.time
  const bottom = leading?.bottom ?? time.period

  return (
    <Link
      to={`/pedido/${encodeURIComponent(order.id)}`}
      className={`flex min-h-16 items-center gap-3 border-b border-borde py-2 pr-3 pl-4 no-underline last:border-b-0 ${tone === 'muted' ? 'text-tinta-suave' : 'text-tinta'}`}
    >
      <div className={`shrink-0 ${leadingWidth === 'wide' ? 'w-[70px]' : 'w-[52px]'}`}>
        <div className={`text-base leading-[22px] font-extrabold ${tone === 'alert' ? 'text-sin-pago' : ''}`}>{top}</div>
        <div className="text-detalle leading-4 text-tinta-suave">{bottom}</div>
      </div>
      <div className="min-w-0 grow">
        <div className="truncate font-bold">{name ?? order.customer.name}</div>
        {unsyncedIds.has(order.id) ? (
          <div className="flex items-center gap-1 text-etiqueta text-anticipo">
            <CloudOffIcon size={16} />
            Por guardar
          </div>
        ) : (
          <div className="truncate text-etiqueta font-normal text-tinta-suave">{describeOrder(order)}</div>
        )}
      </div>
      {order.status === 'cancelled' ? (
        <span className="shrink-0 text-detalle font-bold text-tinta-suave">Cancelado</span>
      ) : (
        <PaymentChip order={order} />
      )}
    </Link>
  )
}
