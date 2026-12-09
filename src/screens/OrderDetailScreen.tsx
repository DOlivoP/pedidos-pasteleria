import { useState, type ReactNode } from 'react'
import { ChatIcon, CheckIcon, ClockIcon, PhoneIcon, PinIcon, StoreIcon } from '../components/icons'
import { Link } from '../components/Link'
import { PaymentChip } from '../components/PaymentChip'
import { MissingOrder } from '../components/states'
import { BackHeader, Card, PrimaryButton, SecondaryButton } from '../components/ui'
import { goBack } from '../router'
import { useOrders } from '../store/context'
import type { Order, OrderItem } from '../types/order'
import { capitalize, formatDayMonth, formatLongDate, formatShortDate, formatShortDay, formatTime, relativeDay } from '../utils/dates'
import { channelSentence, describeItem, flavorLabel, tierLabel } from '../utils/orders'
import { DECORATION_LABELS } from '../utils/quote'
import { formatPrice, getPaymentSummary, totalPaid } from '../utils/payments'
import { callUrl, whatsappUrl } from '../utils/phone'
import { useNow } from '../utils/useNow'

export function OrderDetailScreen({ id }: { id: string }) {
  const { getOrder, setStatus, savingIds } = useOrders()
  const now = useNow()
  const order = getOrder(id)

  if (!order) return <MissingOrder title="Pedido" />

  const editPath = `/pedido/${encodeURIComponent(order.id)}/editar`
  const saving = savingIds.has(order.id)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader
        title={order.customer.name}
        action={
          order.status !== 'cancelled' && (
            <Link to={editPath} className="inline-flex h-12 shrink-0 items-center px-3 text-label text-primary-ink no-underline">
              Editar
            </Link>
          )
        }
      />

      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 pb-4 *:shrink-0">
        {saving && (
          <Banner tone="pending">
            <span role="status">Guardando el cambio…</span>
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
            title={order.customer.phone || 'Sin teléfono'}
            detail={channelSentence(order.customer.channel)}
          />
          <ContactButtons phone={order.customer.phone} />
        </Card>

        <Card>
          {order.items.map((item, i) => (
            <ItemBlock key={i} item={item} separated={i > 0} />
          ))}
          <div className="h-px bg-line" />
          <Line label="Decoración" value={DECORATION_LABELS[order.decoration]} />
          {order.extras.length > 0 && <Line label="Extras" value={order.extras.join(', ')} />}
          <div>
            <div className="text-label">Diseño y detalles extra</div>
            <div className="whitespace-pre-line">{order.design.trim() || 'Sin detalles extra.'}</div>
          </div>
        </Card>

        <PaymentCard order={order} />

        <div className="text-center text-caption text-ink-muted">
          Registró {order.createdBy.name} el {formatDayMonth(order.createdAt)}
        </div>
      </main>

      <div className="flex shrink-0 flex-col gap-2 p-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))]">
        {order.status === 'pending' && (
          <>
            <PrimaryButton
              disabled={saving}
              onClick={() => {
                void setStatus(order.id, 'delivered')
                goBack()
              }}
            >
              Marcar entregado
            </PrimaryButton>
            <button
              type="button"
              disabled={saving}
              className="h-12 text-label text-unpaid disabled:opacity-60"
              onClick={() => {
                if (window.confirm(`¿Cancelar el pedido de ${order.customer.name}? Lo puedes recuperar después.`)) void setStatus(order.id, 'cancelled')
              }}
            >
              Cancelar pedido
            </button>
          </>
        )}
        {order.status === 'delivered' && (
          <SecondaryButton disabled={saving} onClick={() => void setStatus(order.id, 'pending')}>
            Todavía no se entrega
          </SecondaryButton>
        )}
        {order.status === 'cancelled' && (
          <SecondaryButton disabled={saving} onClick={() => void setStatus(order.id, 'pending')}>
            Recuperar pedido
          </SecondaryButton>
        )}
      </div>
    </div>
  )
}

/** "Hoy, 1:30 p. m.", "Mañana, 9:00 a. m." o "Vie 6, 7:00 p. m." */
function whenLabel(date: Date, now: Date): string {
  const day = relativeDay(date, now)
  return `${day.startsWith('el ') ? formatShortDay(date) : capitalize(day)}, ${formatTime(date)}`
}

/** Botones para llamar o escribir al cliente. Sin un número válido, no aparecen. */
function ContactButtons({ phone }: { phone: string }) {
  const call = callUrl(phone)
  const chat = whatsappUrl(phone)
  if (!call && !chat) return null
  const buttonClass = 'flex h-11 flex-1 basis-0 items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface text-label text-ink no-underline'
  return (
    <div className="flex gap-2 pl-8">
      {call && (
        <a href={call} className={buttonClass}>
          <PhoneIcon size={18} />
          Llamar
        </a>
      )}
      {chat && (
        <a href={chat} target="_blank" rel="noreferrer" className={buttonClass}>
          <ChatIcon size={18} />
          WhatsApp
        </a>
      )}
    </div>
  )
}

function InfoRow({ icon, title, detail }: { icon: ReactNode; title: ReactNode; detail: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="inline-flex pt-0.5 text-primary-ink">{icon}</span>
      <div className="min-w-0">
        <div className="break-words">{title}</div>
        <div className="text-caption text-ink-muted">{detail}</div>
      </div>
    </div>
  )
}

function ItemBlock({ item, separated }: { item: OrderItem; separated: boolean }) {
  return (
    <>
      {separated && <div className="h-px bg-line" />}
      <div className="font-bold">{describeItem(item)}</div>
      {item.kind === 'cake' ? (
        item.tiers.map((tier, i) => <Line key={i} label={tierLabel(i, item.tiers.length)} value={flavorLabel(tier.flavor, tier.filling)} />)
      ) : (
        <Line label="Sabor" value={flavorLabel(item.flavor, item.filling)} />
      )}
    </>
  )
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span>{label}</span>
      <span className={`text-right ${strong ? 'text-amount' : ''}`}>{value}</span>
    </div>
  )
}

function PaymentCard({ order }: { order: Order }) {
  const { addPayment } = useOrders()
  const { remaining } = getPaymentSummary(order)
  const paid = totalPaid(order)
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')

  const save = () => {
    const value = Number(amount.replace(/[^\d]/g, ''))
    if (!value) {
      setError('Escribe cuánto pagaron.')
      return
    }
    if (value > remaining) {
      setError(`Es más de lo que falta (${formatPrice(remaining)}).`)
      return
    }
    void addPayment(order.id, value)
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
        <ul className="-mt-2 flex flex-col text-caption text-ink-muted">
          {order.payments.map((p) => (
            <li key={p.id}>
              {formatPrice(p.amount)} el {formatShortDate(p.paidAt)} · recibió {p.receivedBy.name}
            </li>
          ))}
        </ul>
      )}
      <div className="h-px bg-line" />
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
          <label htmlFor="pago" className="text-label">
            ¿Cuánto pagaron?
          </label>
          <div className={`flex h-12 items-center gap-1 rounded-md border-[1.5px] bg-surface px-4 ${error ? 'border-unpaid' : 'border-line-strong'}`}>
            <span className="text-ink-muted">$</span>
            <input
              id="pago"
              inputMode="numeric"
              autoFocus
              // Viene lleno con lo que falta; al tocarlo se selecciona para escribir otro monto encima.
              onFocus={(e) => e.currentTarget.select()}
              aria-invalid={error ? true : undefined}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value.replace(/[^\d]/g, ''))
                setError('')
              }}
              className="h-11 min-w-0 grow bg-transparent outline-none"
            />
          </div>
          {error && <div className="text-caption font-bold text-unpaid">{error}</div>}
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
  ok: 'bg-paid-soft text-paid',
  alert: 'bg-unpaid-soft text-unpaid',
  pending: 'bg-deposit-soft text-deposit',
}

function Banner({ tone, children }: { tone: keyof typeof BANNER_STYLES; children: ReactNode }) {
  const style = BANNER_STYLES[tone]
  return <div className={`flex items-center justify-center gap-2 rounded-md px-4 py-3 text-label ${style}`}>{children}</div>
}
