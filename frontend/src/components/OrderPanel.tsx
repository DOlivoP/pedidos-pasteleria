import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { PhotosCard } from './OrderPhotos'
import { useOrders } from '../store/context'
import type { Order } from '../types/order'
import { capitalize, formatDayMonth, formatLongDate, formatShortDate, whenLabel } from '../utils/dates'
import { channelSentence } from '../utils/orders'
import { formatPrice, getPaymentSummary, paymentError, totalPaid } from '../utils/payments'
import { useNow } from '../utils/useNow'
import { ContactButtons, InfoRow, Line, LineBlock } from './details'
import { ChatIcon, CheckIcon, CloseIcon, PinIcon, StoreIcon } from './icons'
import { Link } from './Link'
import { MoneyInput, PrimaryButton, SecondaryButton } from './ui'

/**
 * El detalle de un pedido en computadora: un panel a la derecha de la tabla, que sigue a la
 * vista. Tiene lo mismo que la pantalla de detalle del celular y se cierra con la equis o Esc.
 */
export function OrderPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { getOrder } = useOrders()
  const order = getOrder(id)
  const panelRef = useRef<HTMLElement>(null)
  const titleId = useId()
  const [paying, setPaying] = useState(false)

  // Al abrir, el foco pasa al panel para que el teclado y el lector de pantalla sigan ahí.
  useEffect(() => {
    panelRef.current?.focus()
  }, [])

  useEffect(() => {
    if (paying) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paying, onClose])

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="absolute inset-y-0 right-0 z-10 flex w-[440px] max-w-full flex-col border-l border-line bg-surface shadow-[-12px_0_32px_rgba(42,29,34,0.12)] outline-none"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-line py-3 pr-3 pl-6">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-caption text-ink-muted">Pedido de</span>
          <h2 id={titleId} className="truncate font-heading text-[24px] leading-[30px] font-bold">
            {order?.customer.name ?? 'Pedido'}
          </h2>
        </div>
        {order && order.status !== 'cancelled' && (
          <Link to={`/pedido/${encodeURIComponent(order.id)}/editar`} className="inline-flex h-11 items-center px-2 text-label text-primary-ink no-underline">
            Editar
          </Link>
        )}
        <button type="button" onClick={onClose} aria-label="Cerrar el detalle" className="inline-flex size-11 items-center justify-center rounded-md text-ink hover:bg-muted">
          <CloseIcon />
        </button>
      </header>

      {order ? (
        <>
          <PanelBody order={order} onPay={() => setPaying(true)} />
          <PanelActions order={order} />
          {paying && <PayDialog order={order} onClose={() => setPaying(false)} />}
        </>
      ) : (
        <p className="p-6 text-ink-muted">Este pedido ya no existe. Puede que alguien lo haya borrado.</p>
      )}
    </aside>
  )
}

const STATUS = {
  pending: { label: 'Por entregar', style: 'bg-primary-soft text-primary-ink', dot: 'bg-primary' },
  delivered: { label: 'Entregado', style: 'bg-paid-soft text-paid', dot: 'bg-paid' },
  cancelled: { label: 'Cancelado', style: 'bg-unpaid-soft text-unpaid', dot: 'bg-unpaid' },
} as const

function PanelBody({ order, onPay }: { order: Order; onPay: () => void }) {
  const { savingIds } = useOrders()
  const now = useNow()
  const status = STATUS[order.status]
  const { remaining } = getPaymentSummary(order)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pt-4 pb-6 *:shrink-0">
      <div className="flex items-center justify-between gap-3">
        <span className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 font-bold ${status.style}`}>
          <span aria-hidden="true" className={`size-2.5 rounded-pill ${status.dot}`} />
          {status.label}
        </span>
        {savingIds.has(order.id) && (
          <span role="status" className="text-caption text-deposit">
            Guardando el cambio…
          </span>
        )}
      </div>

      <Section title="Entrega">
        <div>
          <div className="font-bold">{whenLabel(order.deliveryAt, now)}</div>
          <div className="text-caption text-ink-muted">{capitalize(formatLongDate(order.deliveryAt))}</div>
        </div>
        {order.delivery.method === 'delivery' ? (
          <InfoRow icon={<PinIcon size={20} />} title={order.delivery.address} detail="Entrega a domicilio" />
        ) : (
          <InfoRow icon={<StoreIcon size={20} />} title="Recoge en el local" detail="El cliente pasa por él" />
        )}
      </Section>

      <Section title="Cliente">
        <InfoRow icon={<ChatIcon size={20} />} title={order.customer.phone || 'Sin teléfono'} detail={channelSentence(order.customer.channel)} />
        <ContactButtons phone={order.customer.phone} />
      </Section>

      <Section title="Productos">
        {order.lines.map((line, i) => (
          <LineBlock key={i} line={line} separated={i > 0} />
        ))}
        <div className="h-px bg-line" />
        <div>
          <div className="text-label">Diseño y detalles extra</div>
          <div className="whitespace-pre-line">{order.design.trim() || 'Sin detalles extra.'}</div>
        </div>
      </Section>

      <Section title="Pagos">
        <Line label="Total" value={formatPrice(order.totalPrice)} />
        {order.payments.length === 0 ? (
          <p className="text-caption text-ink-muted">Todavía no hay pagos.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {order.payments.map((p) => (
              <li key={p.id} className="flex items-baseline justify-between gap-4">
                <span className="text-label font-normal text-ink-muted">
                  {formatShortDate(p.paidAt)} · recibió {p.receivedBy.name}
                </span>
                <span>{formatPrice(p.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className={`flex justify-between rounded-md px-3.5 py-3 font-bold ${remaining > 0 ? 'bg-deposit-soft text-deposit' : 'bg-paid-soft text-paid'}`}>
          <span>{remaining > 0 ? 'Por cobrar' : 'Pagado completo'}</span>
          <span>{formatPrice(remaining > 0 ? remaining : order.totalPrice)}</span>
        </div>
        {remaining > 0 && order.status !== 'cancelled' && <SecondaryButton onClick={onPay}>Registrar pago</SecondaryButton>}
      </Section>

      <PhotosCard order={order} />

      <p className="text-caption text-ink-muted">
        Registró {order.createdBy.name} el {formatDayMonth(order.createdAt)}
      </p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="font-heading text-section">{title}</h3>
      {children}
    </section>
  )
}

/** Los botones de abajo. Las mismas reglas que en el celular: con saldo no se puede entregar. */
function PanelActions({ order }: { order: Order }) {
  const { setStatus, savingIds } = useOrders()
  const saving = savingIds.has(order.id)
  const { remaining } = getPaymentSummary(order)

  return (
    <div className="flex shrink-0 flex-col gap-1 border-t border-line px-6 py-3.5">
      {order.status === 'pending' && (
        <>
          {remaining > 0 && (
            <p id="panel-falta-cobrar" className="pb-1 text-center text-label font-normal text-ink-muted">
              Falta cobrar {formatPrice(remaining)}. Registra el pago para poder entregarlo.
            </p>
          )}
          <PrimaryButton disabled={saving || remaining > 0} aria-describedby={remaining > 0 ? 'panel-falta-cobrar' : undefined} onClick={() => void setStatus(order.id, 'delivered')}>
            <CheckIcon size={20} strokeWidth={2.4} />
            Marcar entregado
          </PrimaryButton>
          <button
            type="button"
            disabled={saving}
            className="h-11 text-label text-unpaid disabled:opacity-60"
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
  )
}

/**
 * El cobro, en un cuadro al centro. Usa <dialog> con showModal: el navegador bloquea lo de
 * atrás, mantiene el foco adentro y lo cierra con Esc.
 */
function PayDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const { addPayment } = useOrders()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { remaining } = getPaymentSummary(order)
  const [amount, setAmount] = useState(String(remaining))
  const [error, setError] = useState('')
  const value = Number(amount || 0)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const save = (event: FormEvent) => {
    event.preventDefault()
    const problem = paymentError(value, remaining)
    if (problem) {
      setError(problem)
      return
    }
    void addPayment(order.id, value)
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cobro-titulo"
      onClose={onClose}
      className="m-auto w-[440px] max-w-[calc(100vw-32px)] rounded-[24px] bg-surface p-0 text-ink shadow-[0_24px_60px_rgba(42,29,34,0.3)] backdrop:bg-ink/45"
    >
      <form onSubmit={save} className="flex flex-col gap-4 px-6 pt-5 pb-6">
        <div className="flex items-center justify-between">
          <h2 id="cobro-titulo" className="font-heading text-[24px] leading-[30px] font-bold">
            Registrar pago
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="inline-flex size-11 items-center justify-center rounded-md hover:bg-muted">
            <CloseIcon />
          </button>
        </div>
        <div className="flex flex-col gap-1">
          <Line label="Total del pedido" value={formatPrice(order.totalPrice)} />
          <Line label="Ya pagó" value={formatPrice(totalPaid(order))} />
          <Line label="Por cobrar" value={formatPrice(remaining)} strong />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cobro-monto" className="text-label">
            Monto recibido
          </label>
          <MoneyInput
            id="cobro-monto"
            value={amount}
            invalid={!!error}
            onChange={(next) => {
              setAmount(next)
              setError('')
            }}
          />
          {error ? (
            <p role="alert" className="text-caption font-bold text-unpaid">
              {error}
            </p>
          ) : (
            value === remaining && (
              <p className="flex items-center gap-2 text-label text-paid">
                <CheckIcon size={18} strokeWidth={2.4} />
                Con este pago el pedido queda pagado.
              </p>
            )
          )}
        </div>
        <div className="flex justify-end gap-2">
          <SecondaryButton type="button" onClick={onClose}>
            Cancelar
          </SecondaryButton>
          <PrimaryButton type="submit" className="w-auto! px-6">
            Registrar {value > 0 ? formatPrice(value) : 'pago'}
          </PrimaryButton>
        </div>
      </form>
    </dialog>
  )
}
