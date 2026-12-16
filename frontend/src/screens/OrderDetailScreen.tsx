import { useState } from 'react'
import { Banner, ContactButtons, InfoRow, Line, LineBlock } from '../components/details'
import { CameraIcon, ChatIcon, CheckIcon, ClockIcon, PinIcon, StoreIcon } from '../components/icons'
import { PhotoPicker, PhotoViewer, StoredPhoto } from '../components/photos'
import { Link } from '../components/Link'
import { PaymentChip } from '../components/PaymentChip'
import { MissingOrder } from '../components/states'
import { BackHeader, Card, PrimaryButton, SecondaryButton } from '../components/ui'
import { goBack, navigate } from '../router'
import { useOrders } from '../store/context'
import type { Order, OrderPhoto } from '../types/order'
import { capitalize, formatDayMonth, formatLongDate, formatShortDate, whenLabel } from '../utils/dates'
import { channelSentence } from '../utils/orders'
import { formatPrice, getPaymentSummary, totalPaid } from '../utils/payments'
import { useNow } from '../utils/useNow'

export function OrderDetailScreen({ id }: { id: string }) {
  const { getOrder, setStatus, savingIds } = useOrders()
  const now = useNow()
  const order = getOrder(id)

  if (!order) return <MissingOrder id={id} title="Pedido" />

  const editPath = `/pedido/${encodeURIComponent(order.id)}/editar`
  const saving = savingIds.has(order.id)
  const { remaining } = getPaymentSummary(order)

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
          {order.lines.map((line, i) => (
            <LineBlock key={i} line={line} separated={i > 0} />
          ))}
          <div className="h-px bg-line" />
          <div>
            <div className="text-label">Diseño y detalles extra</div>
            <div className="whitespace-pre-line">{order.design.trim() || 'Sin detalles extra.'}</div>
          </div>
        </Card>

        <PhotosCard order={order} />

        <PaymentCard order={order} />

        <div className="text-center text-caption text-ink-muted">
          Registró {order.createdBy.name} el {formatDayMonth(order.createdAt)}
        </div>
      </main>

      <div className="flex shrink-0 flex-col gap-2 p-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))]">
        {order.status === 'pending' && (
          <>
            {/* Un pastel no sale sin pagarse completo: con saldo, primero se registra el pago. */}
            {remaining > 0 && (
              <p id="falta-cobrar" className="text-center text-label font-normal text-ink-muted">
                Falta cobrar {formatPrice(remaining)}. Registra el pago para poder entregarlo.
              </p>
            )}
            <PrimaryButton
              disabled={saving || remaining > 0}
              aria-describedby={remaining > 0 ? 'falta-cobrar' : undefined}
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
      <Line label="Por cobrar" value={formatPrice(remaining)} strong />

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

const PHOTO_GROUPS = [
  { kind: 'reference', title: 'Referencia', add: 'Agregar referencia' },
  { kind: 'finished', title: 'Terminado', add: 'Agregar foto del pastel' },
] as const

/**
 * Las fotos del pedido: cómo lo quieren y cómo quedó. Las del pastel terminado
 * se pueden pasar al catálogo desde el visor.
 */
function PhotosCard({ order }: { order: Order }) {
  const { addPhoto, removePhoto, savingIds } = useOrders()
  const [viewing, setViewing] = useState<OrderPhoto>()
  const saving = savingIds.has(order.id)

  return (
    <Card>
      <span className="font-bold">Fotos</span>
      {PHOTO_GROUPS.map((group) => {
        const photos = order.photos.filter((p) => p.kind === group.kind)
        // El pastel terminado solo se puede fotografiar si el pedido sigue en pie.
        if (group.kind === 'finished' && order.status === 'cancelled' && photos.length === 0) return null
        return (
          <div key={group.kind} className="flex flex-col gap-2">
            <div className="text-label">{group.title}</div>
            <div className="flex flex-wrap gap-2">
              {photos.map((photo) => (
                <button key={photo.id} type="button" onClick={() => setViewing(photo)} aria-label={`Ver foto: ${group.title.toLocaleLowerCase('es-MX')}`}>
                  <StoredPhoto id={photo.id} alt="" className="size-20 rounded-md" />
                </button>
              ))}
              {order.status !== 'cancelled' && (
                <PhotoPicker
                  onPick={(blob) => void addPhoto(order.id, blob, group.kind)}
                  className={`flex size-20 flex-col items-center justify-center gap-1 rounded-md border-[1.5px] border-dashed border-line-strong bg-surface px-1 text-center text-caption text-ink-muted ${saving ? 'pointer-events-none opacity-60' : ''}`}
                >
                  <CameraIcon size={20} />
                  <span className="sr-only">{group.add}</span>
                  <span aria-hidden="true">Agregar</span>
                </PhotoPicker>
              )}
            </div>
          </div>
        )
      })}

      {viewing && (
        <PhotoViewer
          id={viewing.id}
          alt={viewing.kind === 'finished' ? 'Foto del pastel terminado' : 'Foto de referencia'}
          onClose={() => setViewing(undefined)}
          actions={
            <>
              {viewing.kind === 'finished' && (
                <PrimaryButton
                  onClick={() => navigate(`/ajustes/catalogo/nuevo?pedido=${encodeURIComponent(order.id)}&foto=${encodeURIComponent(viewing.id)}`)}
                >
                  Agregar al catálogo
                </PrimaryButton>
              )}
              <button
                type="button"
                className="h-12 text-label text-white"
                onClick={() => {
                  if (!window.confirm('¿Quitar esta foto del pedido? No se puede deshacer.')) return
                  void removePhoto(order.id, viewing.id)
                  setViewing(undefined)
                }}
              >
                Quitar foto
              </button>
            </>
          }
        />
      )}
    </Card>
  )
}
