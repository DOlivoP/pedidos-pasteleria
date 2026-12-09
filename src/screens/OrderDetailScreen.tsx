import { useState, type ReactNode } from 'react'
import { ChatIcon, CheckIcon, ClockIcon, CloudOffIcon, PinIcon, StoreIcon } from '../components/icons'
import { Link } from '../components/Link'
import { PaymentChip } from '../components/PaymentChip'
import { BackHeader, Card, PrimaryButton, SecondaryButton } from '../components/ui'
import { userName } from '../config'
import { goBack } from '../router'
import { useCurrentUser, useOrders } from '../store/context'
import type { Order, Product } from '../types/order'
import { capitalize, formatDayMonth, formatLongDate, formatShortDate, formatShortDay, formatTime, relativeDay } from '../utils/dates'
import { channelSentence, describeProduct, flavorLabel, tierLabel } from '../utils/orders'
import { formatPrice, getPaymentSummary } from '../utils/payments'
import { useNow } from '../utils/useNow'

export function OrderDetailScreen({ id }: { id: string }) {
  const { getOrder, setStatus, status, unsyncedIds } = useOrders()
  const now = useNow()
  const order = getOrder(id)

  if (!order) {
    return (
      <div className="flex h-full flex-col">
        <BackHeader title="Pedido" />
        <p className="m-4 rounded-lg border border-borde bg-superficie px-4 py-6 text-center text-tinta-suave">
          {status === 'loading' ? 'Cargando el pedido…' : 'No encontramos este pedido.'}
        </p>
      </div>
    )
  }

  const editPath = `/pedido/${encodeURIComponent(order.id)}/editar`

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader
        title={order.customer.name}
        action={
          order.status !== 'cancelled' && (
            <Link to={editPath} className="inline-flex h-12 shrink-0 items-center px-3 text-etiqueta text-dorado-oscuro no-underline">
              Editar
            </Link>
          )
        }
      />

      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 pb-4 *:shrink-0">
        {unsyncedIds.has(order.id) && (
          <Banner tone="pending">
            <CloudOffIcon size={18} /> Guardado en este celular. Se sube cuando vuelva el internet.
          </Banner>
        )}
        {order.status === 'cancelled' && <Banner tone="alert">Este pedido está cancelado.</Banner>}
        {order.status === 'delivered' && (
          <Banner tone="ok">
            <CheckIcon size={18} strokeWidth={2.5} /> Ya se entregó.
          </Banner>
        )}

        <Card>
          <InfoRow icon={<ClockIcon size={20} />} title={<strong>{whenLabel(order.deliveryAt, now)}</strong>} detail={capitalize(formatLongDate(order.deliveryAt))} />
          {order.delivery.method === 'delivery' ? (
            <InfoRow icon={<PinIcon size={20} />} title={order.delivery.address} detail="Entrega a domicilio" />
          ) : (
            <InfoRow icon={<StoreIcon size={20} />} title="Recoge en el local" detail="El cliente pasa por él" />
          )}
          <InfoRow
            icon={<ChatIcon size={20} />}
            title={
              order.customer.phone ? (
                <a href={`tel:${order.customer.phone.replace(/\s/g, '')}`} className="text-tinta">
                  {order.customer.phone}
                </a>
              ) : (
                'Sin teléfono'
              )
            }
            detail={channelSentence(order.customer.channel)}
          />
        </Card>

        <Card>
          {order.products.map((product, i) => (
            <ProductBlock key={i} product={product} separated={i > 0} />
          ))}
          <div className="h-px bg-borde" />
          <div>
            <div className="text-etiqueta">Diseño y detalles extra</div>
            <div className="whitespace-pre-line">{order.design.trim() || 'Sin detalles extra.'}</div>
          </div>
        </Card>

        <PaymentCard order={order} />

        <div className="text-center text-detalle text-tinta-suave">
          Registró {userName(order.createdBy)} el {formatDayMonth(order.createdAt)}
        </div>
      </main>

      <div className="flex shrink-0 flex-col gap-2 p-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))]">
        {order.status === 'pending' && (
          <>
            <PrimaryButton
              onClick={() => {
                setStatus(order.id, 'delivered')
                goBack()
              }}
            >
              Marcar entregado
            </PrimaryButton>
            <button
              type="button"
              className="h-12 text-etiqueta text-sin-pago"
              onClick={() => {
                if (window.confirm(`¿Cancelar el pedido de ${order.customer.name}? Lo puedes recuperar después.`)) setStatus(order.id, 'cancelled')
              }}
            >
              Cancelar pedido
            </button>
          </>
        )}
        {order.status === 'delivered' && <SecondaryButton onClick={() => setStatus(order.id, 'pending')}>Todavía no se entrega</SecondaryButton>}
        {order.status === 'cancelled' && <SecondaryButton onClick={() => setStatus(order.id, 'pending')}>Recuperar pedido</SecondaryButton>}
      </div>
    </div>
  )
}

/** "Hoy, 1:30 p. m.", "Mañana, 9:00 a. m." o "Vie 6, 7:00 p. m." */
function whenLabel(date: Date, now: Date): string {
  const day = relativeDay(date, now)
  return `${day.startsWith('el ') ? formatShortDay(date) : capitalize(day)}, ${formatTime(date)}`
}

function InfoRow({ icon, title, detail }: { icon: ReactNode; title: ReactNode; detail: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="inline-flex pt-0.5 text-dorado-oscuro">{icon}</span>
      <div className="min-w-0">
        <div className="break-words">{title}</div>
        <div className="text-detalle text-tinta-suave">{detail}</div>
      </div>
    </div>
  )
}

function ProductBlock({ product, separated }: { product: Product; separated: boolean }) {
  return (
    <>
      {separated && <div className="h-px bg-borde" />}
      <div className="font-bold">{describeProduct(product)}</div>
      {product.kind === 'cake' ? (
        product.tiers.map((tier, i) => <Line key={i} label={tierLabel(i, product.tiers.length)} value={flavorLabel(tier.flavor, tier.filling)} />)
      ) : (
        <Line label="Sabor" value={flavorLabel(product.flavor, product.filling)} />
      )}
    </>
  )
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span>{label}</span>
      <span className={`text-right ${strong ? 'text-monto' : ''}`}>{value}</span>
    </div>
  )
}

function PaymentCard({ order }: { order: Order }) {
  const { addPayment } = useOrders()
  const user = useCurrentUser()
  const { remaining } = getPaymentSummary(order)
  const paid = order.totalPrice - remaining
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')

  const save = () => {
    const value = Number(amount.replace(/[^\d]/g, ''))
    if (!value) {
      setError('Escribe cuánto pagaron.')
      return
    }
    addPayment(order.id, { amount: value, paidAt: new Date(), receivedBy: user.id })
    setOpen(false)
    setAmount('')
    setError('')
  }

  return (
    <Card>
      <div className="flex items-center justify-between">
        <span className="font-bold">Pago</span>
        <PaymentChip order={order} size="md" variant="status" />
      </div>
      <Line label="Total" value={formatPrice(order.totalPrice)} />
      <Line label="Pagado" value={formatPrice(paid)} />
      {order.payments.length > 0 && (
        <ul className="-mt-2 flex flex-col text-detalle text-tinta-suave">
          {order.payments.map((p, i) => (
            <li key={i}>
              {formatPrice(p.amount)} el {formatShortDate(p.paidAt)} · recibió {userName(p.receivedBy)}
            </li>
          ))}
        </ul>
      )}
      <div className="h-px bg-borde" />
      <Line label="Falta cobrar" value={formatPrice(remaining)} strong />

      {remaining > 0 && order.status !== 'cancelled' && !open && (
        <SecondaryButton
          onClick={() => {
            setAmount(String(remaining))
            setOpen(true)
          }}
        >
          Registrar pago
        </SecondaryButton>
      )}

      {open && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <label htmlFor="pago" className="text-etiqueta">
            ¿Cuánto pagaron?
          </label>
          <div className={`flex h-12 items-center gap-1 rounded-md border-[1.5px] bg-superficie px-4 ${error ? 'border-sin-pago' : 'border-borde-control'}`}>
            <span className="text-tinta-suave">$</span>
            <input
              id="pago"
              inputMode="numeric"
              autoFocus
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value.replace(/[^\d]/g, ''))
                setError('')
              }}
              className="h-11 min-w-0 grow bg-transparent outline-none"
            />
          </div>
          {error && <div className="text-detalle font-bold text-sin-pago">{error}</div>}
          <div className="flex gap-2">
            <SecondaryButton type="button" className="flex-1" onClick={() => setOpen(false)}>
              Cancelar
            </SecondaryButton>
            <PrimaryButton type="submit" className="h-12! flex-1">
              Guardar pago
            </PrimaryButton>
          </div>
        </form>
      )}
    </Card>
  )
}

const BANNER_STYLES = {
  ok: 'bg-pagado-fondo text-pagado',
  alert: 'bg-sin-pago-fondo text-sin-pago',
  pending: 'bg-anticipo-fondo text-anticipo',
}

function Banner({ tone, children }: { tone: keyof typeof BANNER_STYLES; children: ReactNode }) {
  const style = BANNER_STYLES[tone]
  return <div className={`flex items-center justify-center gap-2 rounded-md px-4 py-3 text-etiqueta ${style}`}>{children}</div>
}
