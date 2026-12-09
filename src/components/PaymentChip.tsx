import type { Order } from '../types/order'
import { formatPrice, getPaymentSummary, type PaymentStatus } from '../utils/payments'

const styles: Record<PaymentStatus, string> = {
  unpaid: 'bg-sin-pago-fondo text-sin-pago',
  deposit: 'bg-anticipo-fondo text-anticipo',
  paid: 'bg-pagado-fondo text-pagado',
}

const dots: Record<PaymentStatus, string> = {
  unpaid: 'border-[1.5px] border-current',
  deposit: 'border-[1.5px] border-current bg-[linear-gradient(90deg,currentColor_50%,transparent_50%)]',
  paid: 'bg-current',
}
 
type PaymentChipProps = {
  order: Order
  /** sm para las filas de la lista, md para tarjetas. */
  size?: 'sm' | 'md'
  /**
   * short:  "Falta $300"            (filas)
   * long:   "Anticipo · falta $450" (tarjeta de "Próxima entrega")
   * status: "Anticipo"              (detalle, donde el monto va aparte)
   */
  variant?: 'short' | 'long' | 'status'
}

function chipLabel(status: PaymentStatus, remaining: number, variant: PaymentChipProps['variant']): string {
  if (status === 'paid') return 'Liquidado'
  const falta = `falta ${formatPrice(remaining)}`
  if (status === 'unpaid') return variant === 'long' ? `Sin anticipo · ${falta}` : 'Sin anticipo'
  if (variant === 'status') return 'Anticipo'
  if (variant === 'long') return `Anticipo · ${falta}`
  return `Falta ${formatPrice(remaining)}`
}

export function PaymentChip({ order, size = 'sm', variant = 'short' }: PaymentChipProps) {
  const { status, remaining } = getPaymentSummary(order)
  const sizeClass = size === 'sm' ? 'h-6 px-2 text-detalle font-bold' : 'h-7 px-3 text-etiqueta'

  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill ${sizeClass} ${styles[status]}`}>
      <span aria-hidden="true" className={`size-2.5 rounded-pill ${dots[status]}`} />
      {chipLabel(status, remaining, variant)}
    </span>
  )
}
