import { useState } from 'react'
import { Banner, ContactButtons, InfoRow, ItemBlock, Line } from '../components/details'
import { ChatIcon, CheckIcon, ClockIcon, InboxIcon, PinIcon, StoreIcon } from '../components/icons'
import { Link } from '../components/Link'
import { PhotoViewer, StoredPhoto } from '../components/photos'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { BackHeader, Card, PrimaryButton, SecondaryButton } from '../components/ui'
import { navigate } from '../router'
import { useBrand, useCatalog, useOrders, useRequests } from '../store/context'
import type { OrderRequest } from '../types/request'
import { capitalize, formatLongDate, timeAgo, whenLabel } from '../utils/dates'
import { formatPrice, totalPaid } from '../utils/payments'
import { whatsappUrl } from '../utils/phone'
import { DECORATION_LABELS } from '../utils/quote'
import { acceptedMessage, rejectedMessage } from '../utils/requestMessages'
import { useNow } from '../utils/useNow'

export function RequestDetailScreen({ id }: { id: string }) {
  const { status, retry, getRequest } = useRequests()
  const request = getRequest(id)

  if (!request) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <BackHeader title="Solicitud" fallback="/solicitudes" />
        <div className="p-4">
          {status === 'loading' ? (
            <ListSkeleton label="Cargando la solicitud…" />
          ) : status === 'error' ? (
            <LoadError onRetry={retry} />
          ) : (
            <StateMessage icon={<InboxIcon size={28} />} title="No encontramos esta solicitud">
              Revisa la bandeja de solicitudes.
            </StateMessage>
          )}
        </div>
      </div>
    )
  }
  return <RequestDetail request={request} />
}

function RequestDetail({ request }: { request: OrderRequest }) {
  const { reject } = useRequests()
  const { getOrder } = useOrders()
  const now = useNow()
  const [confirming, setConfirming] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [viewing, setViewing] = useState<{ id: string; alt: string }>()
  const { getModel } = useCatalog()
  const shopName = useBrand().brand.name
  const modelPhotoId = request.modelId ? getModel(request.modelId)?.photoId : undefined
  const photos = [
    request.referencePhotoId && { id: request.referencePhotoId, alt: 'Foto que mandó el cliente', label: 'Su foto' },
    modelPhotoId && { id: modelPhotoId, alt: `Modelo ${request.modelName ?? ''}`, label: 'Modelo' },
  ].filter((p): p is { id: string; alt: string; label: string } => !!p)

  const order = request.orderId ? getOrder(request.orderId) : undefined
  const message = request.status === 'accepted' ? acceptedMessage(shopName, request, order?.totalPrice ?? request.estimatedPrice, order ? totalPaid(order) : 0) : rejectedMessage(shopName, request)
  const notifyUrl = request.status === 'new' ? undefined : whatsappUrl(request.customer.phone, message)

  async function confirmReject() {
    setRejecting(true)
    await reject(request.id)
    setRejecting(false)
    setConfirming(false)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title={request.customer.name} fallback="/solicitudes" />

      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 pb-4 *:shrink-0">
        {request.status === 'accepted' && (
          <Banner tone="ok">
            <CheckIcon size={18} strokeWidth={2.5} /> Aceptada{request.reviewedBy && ` por ${request.reviewedBy.name}`}.
            {request.orderId && (
              <Link to={`/pedido/${encodeURIComponent(request.orderId)}`} className="font-bold underline underline-offset-2">
                Ver pedido
              </Link>
            )}
          </Banner>
        )}
        {request.status === 'rejected' && <Banner tone="alert">Rechazada{request.reviewedBy && ` por ${request.reviewedBy.name}`}.</Banner>}

        <Card>
          <InfoRow icon={<ClockIcon size={20} />} title={<strong>{whenLabel(request.deliveryAt, now)}</strong>} detail={capitalize(formatLongDate(request.deliveryAt))} />
          {request.delivery.method === 'delivery' ? (
            <InfoRow icon={<PinIcon size={20} />} title={request.delivery.address} detail="Entrega a domicilio" />
          ) : (
            <InfoRow icon={<StoreIcon size={20} />} title="Pasa por él" detail="El cliente recoge en el local" />
          )}
          <InfoRow icon={<ChatIcon size={20} />} title={request.customer.phone} detail={`Llegó por el link ${timeAgo(request.createdAt, now)}`} />
          <ContactButtons phone={request.customer.phone} />
        </Card>

        {(request.modelName || photos.length > 0) && (
          <Card>
            {request.modelName && <Line label="Escogió el modelo" value={request.modelName} />}
            {photos.length > 0 && (
              <div className="flex gap-3">
                {photos.map((p) => (
                  <button key={p.id} type="button" onClick={() => setViewing(p)} className="flex flex-col items-start gap-1" aria-label={`Ver ${p.alt.toLocaleLowerCase('es-MX')}`}>
                    <StoredPhoto id={p.id} alt="" className="size-24 rounded-md" />
                    <span className="text-caption text-ink-muted">{p.label}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        )}

        <Card>
          {request.items.map((item, i) => (
            <ItemBlock key={i} item={item} separated={i > 0} />
          ))}
          <div className="h-px bg-line" />
          <Line label="Decoración" value={DECORATION_LABELS[request.decoration]} />
          {request.extras.length > 0 && <Line label="Extras" value={request.extras.join(', ')} />}
          <div>
            <div className="text-label">Lo que pidió del diseño</div>
            <div className="whitespace-pre-line">{request.design.trim() || 'No escribió nada.'}</div>
          </div>
        </Card>

        <Card>
          <Line label="Precio aproximado" value={formatPrice(request.estimatedPrice)} strong />
          {request.status === 'new' && <p className="-mt-1 text-caption text-ink-muted">Es lo que vio el cliente. Al aceptar puedes cambiarlo y registrar el anticipo.</p>}
        </Card>
      </main>

      <div className="flex shrink-0 flex-col gap-2 p-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))]">
        {request.status === 'new' && !confirming && (
          <>
            <PrimaryButton onClick={() => navigate(`/nuevo?solicitud=${encodeURIComponent(request.id)}`)}>Aceptar y crear pedido</PrimaryButton>
            <button type="button" className="h-12 text-label text-unpaid" onClick={() => setConfirming(true)}>
              Rechazar
            </button>
          </>
        )}
        {request.status === 'new' && confirming && (
          <div role="group" aria-label="Confirmar rechazo" className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
            <p className="text-label">¿Rechazar la solicitud de {request.customer.name}? Después le puedes avisar por WhatsApp.</p>
            <div className="flex gap-2">
              <SecondaryButton className="flex-1" disabled={rejecting} onClick={() => setConfirming(false)}>
                No
              </SecondaryButton>
              <button
                type="button"
                disabled={rejecting}
                onClick={() => void confirmReject()}
                className="h-12 flex-1 rounded-md bg-unpaid font-bold text-white disabled:opacity-60"
              >
                {rejecting ? 'Rechazando…' : 'Sí, rechazar'}
              </button>
            </div>
          </div>
        )}
        {notifyUrl && (
          <a href={notifyUrl} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-md bg-primary font-bold text-white no-underline">
            <ChatIcon size={20} />
            Avisar por WhatsApp
          </a>
        )}
      </div>
      {viewing && <PhotoViewer id={viewing.id} alt={viewing.alt} onClose={() => setViewing(undefined)} />}
    </div>
  )
}
