import { useMemo, useState } from 'react'
import { InboxIcon } from '../components/icons'
import { ExtrasPicker, FormSection, ProductsFields } from '../components/OrderFields'
import { PhotoField } from '../components/photos'
import { ListSkeleton, MissingOrder, StateMessage } from '../components/states'
import { BackHeader, Choice, Field, inputClass, MoneyInput, PrimaryButton, TextInput } from '../components/ui'
import { goBack, navigate } from '../router'
import { useOrders, usePrices, useRequests } from '../store/context'
import type { Channel, Order, OrderInput } from '../types/order'
import type { OrderRequest } from '../types/request'
import { combineDateTime, dateKey, timeKey } from '../utils/dates'
import { emptyProduct, fromDraft, toDraft, type ProductDraft } from '../utils/productDraft'
import { formatPrice, totalPaid } from '../utils/payments'
import { quoteOrder } from '../utils/quote'

/* ---------- Borrador del formulario ---------- */

type Draft = {
  name: string
  phone: string
  channel: Channel
  products: ProductDraft[]
  extras: string[]
  design: string
  /** Foto de referencia para un pedido nuevo. Se sube después de crear el pedido. */
  photo: Blob | undefined
  day: string
  time: string
  method: 'delivery' | 'pickup'
  address: string
  total: string
  /**
   * Si la persona ya escribió el precio a mano. Mientras sea false, el precio
   * total sigue al sugerido por el cotizador.
   */
  priceTouched: boolean
  deposit: string
}

type Errors = Partial<Record<'name' | 'day' | 'time' | 'address' | 'total' | 'deposit', string>>

function initialDraft(order: Order | undefined, day: string | undefined, request?: OrderRequest): Draft {
  if (request) {
    return {
      name: request.customer.name,
      phone: request.customer.phone,
      channel: 'link',
      products: request.items.map(toDraft),
      extras: [...request.extras],
      // El nombre del modelo queda escrito en el diseño para que el equipo sepa de cuál se trata.
      design: request.modelName ? `Como el modelo "${request.modelName}". ${request.design}`.trim() : request.design,
      day: dateKey(request.deliveryAt),
      time: timeKey(request.deliveryAt),
      method: request.delivery.method,
      address: request.delivery.method === 'delivery' ? request.delivery.address : '',
      // Se parte del precio que vio el cliente. Si la lista cambió desde entonces, aparece "Usar el sugerido".
      total: String(request.estimatedPrice),
      priceTouched: true,
      deposit: '',
      photo: undefined,
    }
  }
  if (!order) {
    return {
      name: '', phone: '', channel: 'whatsapp', products: [emptyProduct()], extras: [], design: '', photo: undefined,
      day: day ?? dateKey(new Date()), time: '', method: 'delivery', address: '', total: '', priceTouched: false, deposit: '',
    }
  }
  return {
    name: order.customer.name,
    phone: order.customer.phone,
    channel: order.customer.channel,
    products: order.items.map(toDraft),
    extras: [...order.extras],
    design: order.design,
    day: dateKey(order.deliveryAt),
    time: timeKey(order.deliveryAt),
    method: order.delivery.method,
    address: order.delivery.method === 'delivery' ? order.delivery.address : '',
    total: String(order.totalPrice),
    // Al editar se respeta el precio acordado; el sugerido solo se muestra.
    priceTouched: true,
    deposit: '',
    photo: undefined,
  }
}

const toNumber = (text: string) => Number(text.replace(/[^\d]/g, '')) || 0

/* ---------- Pantalla ---------- */

export function OrderFormScreen({ orderId, day, requestId }: { orderId?: string; day?: string; requestId?: string }) {
  const { getOrder } = useOrders()
  const existing = orderId ? getOrder(orderId) : undefined

  // Al editar, se espera a que llegue el pedido antes de llenar el formulario.
  if (orderId && !existing) return <MissingOrder title="Editar pedido" />
  if (requestId) return <FromRequest requestId={requestId} />
  return <OrderForm existing={existing} day={day} />
}

/** Nuevo pedido a partir de una solicitud del link: espera a que cargue la bandeja. */
function FromRequest({ requestId }: { requestId: string }) {
  const { status, getRequest } = useRequests()
  const request = getRequest(requestId)

  if (request?.status === 'new') return <OrderForm existing={undefined} day={undefined} request={request} />
  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Nuevo pedido" fallback="/solicitudes" />
      <div className="p-4">
        {status === 'loading' ? (
          <ListSkeleton label="Cargando la solicitud…" />
        ) : (
          <StateMessage icon={<InboxIcon />} title={request ? 'Esta solicitud ya se revisó' : 'No encontramos esta solicitud'}>
            Revisa la bandeja de solicitudes.
          </StateMessage>
        )}
      </div>
    </div>
  )
}

function OrderForm({ existing, day, request }: { existing: Order | undefined; day: string | undefined; request?: OrderRequest }) {
  const { createOrder, updateOrder } = useOrders()
  const { refresh: refreshRequests } = useRequests()
  const prices = usePrices()
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => initialDraft(existing, day, request))
  const [errors, setErrors] = useState<Errors>({})

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const items = useMemo(() => draft.products.map(fromDraft), [draft.products])
  const quote = useMemo(
    () => (prices.priceList ? quoteOrder({ items, extras: draft.extras, delivery: draft.method === 'delivery' ? { method: 'delivery', address: '' } : { method: 'pickup' } }, prices.priceList) : undefined),
    [items, draft.extras, draft.method, prices.priceList],
  )
  const totalText = !draft.priceTouched && quote ? String(quote.total) : draft.total
  const total = toNumber(totalText)
  const alreadyPaid = existing ? totalPaid(existing) : toNumber(draft.deposit)
  const remaining = Math.max(0, total - alreadyPaid)

  const submit = async () => {
    if (saving) return
    const found: Errors = {}
    if (!draft.name.trim()) found.name = 'Escribe el nombre del cliente.'
    if (!draft.day) found.day = 'Escoge el día.'
    if (!draft.time) found.time = 'Escoge la hora.'
    if (draft.method === 'delivery' && !draft.address.trim()) found.address = 'Escribe a dónde se lleva.'
    if (!total) found.total = 'Escribe el precio.'
    else if (existing && total < alreadyPaid) found.total = `No puede ser menor a lo que ya pagaron (${formatPrice(alreadyPaid)}).`
    if (!existing && total && alreadyPaid > total) found.deposit = 'No puede ser mayor al precio.'
    const deliveryAt = combineDateTime(draft.day, draft.time)
    if (draft.day && draft.time && !deliveryAt) found.time = 'Revisa la fecha y la hora.'

    setErrors(found)
    if (Object.keys(found).length > 0 || !deliveryAt) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    const input: OrderInput = {
      customer: { name: draft.name.trim(), phone: draft.phone.trim(), channel: draft.channel },
      items,
      extras: draft.extras,
      design: draft.design.trim(),
      deliveryAt,
      delivery: draft.method === 'delivery' ? { method: 'delivery', address: draft.address.trim() } : { method: 'pickup' },
      totalPrice: total,
    }

    // Si falla, el aviso de error aparece arriba y el formulario se queda como estaba.
    setSaving(true)
    const saved = existing ? await updateOrder(existing.id, input, existing.version) : await createOrder({ ...input, deposit: toNumber(draft.deposit), requestId: request?.id }, draft.photo)
    if (!saved) {
      setSaving(false)
      return
    }

    // Desde una solicitud se regresa a ella, que ahora ofrece avisarle al cliente.
    if (request) {
      refreshRequests()
      navigate(`/solicitud/${encodeURIComponent(request.id)}`, { replace: true })
    } else if (existing) goBack(`/pedido/${encodeURIComponent(saved.id)}`)
    else navigate(`/pedido/${encodeURIComponent(saved.id)}`, { replace: true })
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title={existing ? 'Editar pedido' : 'Nuevo pedido'} fallback={request ? `/solicitud/${encodeURIComponent(request.id)}` : '/'} />

      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-8 *:shrink-0"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <FormSection title="Cliente">
          <Field label="Nombre" htmlFor="nombre" error={errors.name}>
            <TextInput id="nombre" autoComplete="off" value={draft.name} invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <Field label="Teléfono" htmlFor="telefono">
            <TextInput id="telefono" type="tel" inputMode="tel" autoComplete="off" value={draft.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          {/* Un pedido del link no cambia de canal, así que no se ofrece escogerlo. */}
          {draft.channel === 'link' ? (
            <p className="text-label font-normal text-ink-muted">Llegó por el link de pedidos.</p>
          ) : (
            <Choice
              label="Llegó por"
              value={draft.channel}
              onChange={(v) => set('channel', v)}
              options={[
                { value: 'whatsapp', label: 'WhatsApp' },
                { value: 'facebook', label: 'Facebook' },
                { value: 'in-person', label: 'En persona' },
              ]}
            />
          )}
        </FormSection>

        <FormSection title={draft.products.length > 1 ? 'Productos' : 'Producto'}>
          <ProductsFields products={draft.products} priceList={prices.priceList} onChange={(products) => set('products', products)} />
        </FormSection>

        <FormSection title="Diseño">
          {existing ? (
            <p className="text-caption text-ink-muted">Las fotos se agregan y se quitan desde el detalle del pedido.</p>
          ) : (
            <PhotoField
              label="Foto de referencia (opcional)"
              alt="Foto de referencia del pedido"
              hint={request?.referencePhotoId ? 'La foto que mandó el cliente ya se incluye en el pedido.' : undefined}
              photo={draft.photo}
              onChange={(photo) => set('photo', photo)}
            />
          )}
          <ExtrasPicker priceList={prices.priceList} selected={draft.extras} onChange={(extras) => set('extras', extras)} />
          <Field label="Diseño y detalles extra" htmlFor="diseno">
            <textarea
              id="diseno"
              rows={3}
              value={draft.design}
              onChange={(e) => set('design', e.target.value)}
              className={`${inputClass} h-auto resize-none py-3`}
            />
          </Field>
        </FormSection>

        <FormSection title="Entrega">
          <div className="flex gap-3">
            <Field label="Fecha" htmlFor="fecha" error={errors.day}>
              <TextInput id="fecha" type="date" value={draft.day} invalid={!!errors.day} onChange={(e) => set('day', e.target.value)} />
            </Field>
            <Field label="Hora" htmlFor="hora" error={errors.time}>
              <TextInput id="hora" type="time" step={900} value={draft.time} invalid={!!errors.time} onChange={(e) => set('time', e.target.value)} />
            </Field>
          </div>
          <Choice
            label="Cómo se entrega"
            value={draft.method}
            onChange={(v) => set('method', v)}
            options={[
              { value: 'delivery', label: 'A domicilio' },
              { value: 'pickup', label: 'Recoge en el local' },
            ]}
          />
          {draft.method === 'delivery' && (
            <Field label="Dirección" htmlFor="direccion" error={errors.address}>
              <TextInput id="direccion" autoComplete="off" value={draft.address} invalid={!!errors.address} onChange={(e) => set('address', e.target.value)} />
            </Field>
          )}
        </FormSection>

        <FormSection title="Pago">
          <div className="flex gap-3">
            <Field label="Precio total" htmlFor="total" error={errors.total}>
              <MoneyInput
                id="total"
                value={totalText}
                invalid={!!errors.total}
                onChange={(v) => {
                  setDraft((d) => ({ ...d, total: v, priceTouched: true }))
                  setErrors((e) => ({ ...e, total: undefined }))
                }}
              />
            </Field>
            {existing ? (
              <Field label="Ya pagaron">
                <div className="flex h-12 items-center px-1 text-ink-muted">{formatPrice(alreadyPaid)}</div>
              </Field>
            ) : (
              <Field label="Anticipo recibido" htmlFor="anticipo" error={errors.deposit}>
                <MoneyInput id="anticipo" value={draft.deposit} invalid={!!errors.deposit} onChange={(v) => set('deposit', v)} />
              </Field>
            )}
          </div>
          <SuggestedPrice
            status={prices.status}
            onRetry={prices.retry}
            quote={quote}
            total={total}
            onUse={() => {
              setDraft((d) => ({ ...d, priceTouched: false }))
              setErrors((e) => ({ ...e, total: undefined }))
            }}
          />
          <div className="flex items-center justify-between rounded-md border border-line bg-surface px-4 py-3">
            <span>Por cobrar</span>
            <span className="text-amount">{formatPrice(remaining)}</span>
          </div>
          {existing && <div className="-mt-2 text-caption text-ink-muted">Los pagos nuevos se registran desde el detalle del pedido.</div>}
        </FormSection>

        <PrimaryButton type="submit" disabled={saving}>
          {saving ? 'Guardando…' : existing ? 'Guardar cambios' : 'Guardar pedido'}
        </PrimaryButton>
      </form>
    </div>
  )
}

/* ---------- Piezas del formulario ---------- */

/** El precio sugerido por el cotizador, con su desglose. */
function SuggestedPrice({
  status,
  onRetry,
  quote,
  total,
  onUse,
}: {
  status: 'loading' | 'ready' | 'error'
  onRetry: () => void
  quote: ReturnType<typeof quoteOrder> | undefined
  total: number
  onUse: () => void
}) {
  if (status === 'loading') return <p className="text-caption text-ink-muted">Cargando la lista de precios…</p>
  if (status === 'error' || !quote) {
    return (
      <p className="text-caption text-ink-muted">
        No pudimos cargar la lista de precios, así que no hay precio sugerido.{' '}
        <button type="button" onClick={onRetry} className="font-bold text-primary-ink underline underline-offset-2">
          Intentar de nuevo
        </button>
      </p>
    )
  }

  const differs = total !== quote.total
  return (
    <div className="flex flex-col gap-2 rounded-md bg-primary-soft px-4 py-3 text-primary-ink">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-label">Precio sugerido</span>
        <span className="text-amount">{formatPrice(quote.total)}</span>
      </div>
      {differs && (
        <button type="button" onClick={onUse} className="self-start text-label underline underline-offset-2">
          Usar el sugerido ({formatPrice(quote.total)})
        </button>
      )}
      <details className="text-caption">
        <summary className="cursor-pointer py-1 font-bold">Desglose</summary>
        <ul className="mt-1 flex flex-col gap-0.5">
          {quote.lines.map((line, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>{line.label}</span>
              <span>{formatPrice(line.amount)}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
