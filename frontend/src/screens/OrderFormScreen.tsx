import { useState } from 'react'
import { InboxIcon } from '../components/icons'
import { LineCustomizer, LineList, ProductPicker } from '../components/LinePicker'
import { PhotoField } from '../components/photos'
import { ListSkeleton, MissingOrder, StateMessage } from '../components/states'
import { BackHeader, Choice, Field, FormSection, inputClass, MoneyInput, PrimaryButton, TextInput } from '../components/ui'
import { goBack, navigate } from '../router'
import { useBrand, useOrders, useProducts, useRequests } from '../store/context'
import type { Channel, Order, OrderInput } from '../types/order'
import type { Product } from '../types/product'
import type { OrderRequest } from '../types/request'
import { combineDateTime, dateKey, timeKey } from '../utils/dates'
import { linesTotal } from '../utils/lines'
import { draftFromChoice, draftsFromOrder, draftsFromRequest, isOrphan, linesToInput, newLinesToInput, type LineDraft } from '../utils/orderLines'
import { formatPrice, totalPaid } from '../utils/payments'

/* ---------- Borrador del formulario ---------- */

type Draft = {
  name: string
  phone: string
  channel: Channel
  lines: LineDraft[]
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
   * total sigue al sugerido: los productos más el envío.
   */
  priceTouched: boolean
  deposit: string
}

type Errors = Partial<Record<'name' | 'lines' | 'day' | 'time' | 'address' | 'total' | 'deposit', string>>

/** Lo que se ve: el pedido, la lista de productos o las opciones de uno. */
type View = { name: 'form' } | { name: 'pick' } | { name: 'customize'; product: Product; editing?: LineDraft }

/** Un pedido lleva a lo más 20 renglones, igual que en la API. */
const MAX_LINES = 20

function initialDraft(order: Order | undefined, day: string | undefined, request: OrderRequest | undefined, products: Product[]): Draft {
  if (request) {
    return {
      name: request.customer.name,
      phone: request.customer.phone,
      channel: 'link',
      lines: draftsFromRequest(request.lines, products),
      // El nombre del modelo queda escrito en el diseño para que el equipo sepa de cuál se trata.
      design: request.modelName ? `Como el modelo "${request.modelName}". ${request.design}`.trim() : request.design,
      day: dateKey(request.deliveryAt),
      time: timeKey(request.deliveryAt),
      method: request.delivery.method,
      address: request.delivery.method === 'delivery' ? request.delivery.address : '',
      // Se parte del precio que vio el cliente. Si los precios cambiaron desde entonces, aparece "Usar el sugerido".
      total: String(request.estimatedPrice),
      priceTouched: true,
      deposit: '',
      photo: undefined,
    }
  }
  if (!order) {
    return {
      name: '', phone: '', channel: 'whatsapp', lines: [], design: '', photo: undefined,
      day: day ?? dateKey(new Date()), time: '', method: 'delivery', address: '', total: '', priceTouched: false, deposit: '',
    }
  }
  return {
    name: order.customer.name,
    phone: order.customer.phone,
    channel: order.customer.channel,
    lines: draftsFromOrder(order.lines),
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
  if (orderId && !existing) return <MissingOrder id={orderId} title="Editar pedido" />
  if (requestId) return <FromRequest requestId={requestId} />
  return <OrderForm existing={existing} day={day} />
}

/** Nuevo pedido a partir de una solicitud del link: espera a que carguen la bandeja y los productos. */
function FromRequest({ requestId }: { requestId: string }) {
  const { status, getRequest } = useRequests()
  const products = useProducts()
  const request = getRequest(requestId)

  // Si los productos no cargan, los renglones se quedan con la copia de la solicitud.
  if (request?.status === 'new' && products.status !== 'loading') return <OrderForm existing={undefined} day={undefined} request={request} />
  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Nuevo pedido" fallback="/solicitudes" />
      <div className="p-4">
        {status === 'loading' || (request?.status === 'new' && products.status === 'loading') ? (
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
  const products = useProducts()
  const { deliveryFee } = useBrand()
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => initialDraft(existing, day, request, products.products))
  const [errors, setErrors] = useState<Errors>({})
  const [view, setView] = useState<View>({ name: 'form' })

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const productsTotal = linesTotal(draft.lines.map((d) => d.line))
  const fee = draft.method === 'delivery' ? (deliveryFee ?? 0) : 0
  const suggested = draft.lines.length > 0 ? productsTotal + fee : undefined
  const totalText = !draft.priceTouched && suggested !== undefined ? String(suggested) : draft.total
  const total = toNumber(totalText)
  const alreadyPaid = existing ? totalPaid(existing) : toNumber(draft.deposit)
  const remaining = Math.max(0, total - alreadyPaid)

  const submit = async () => {
    if (saving) return
    const found: Errors = {}
    if (!draft.name.trim()) found.name = 'Escribe el nombre del cliente.'
    if (draft.lines.length === 0) found.lines = 'Agrega al menos un producto.'
    else if (draft.lines.some(isOrphan)) found.lines = 'Quita los productos que ya no existen.'
    if (!draft.day) found.day = 'Escoge el día.'
    if (!draft.time) found.time = 'Escoge la hora.'
    if (draft.method === 'delivery' && !draft.address.trim()) found.address = 'Escribe la dirección de entrega.'
    if (!total) found.total = 'Escribe el precio.'
    else if (existing && total < alreadyPaid) found.total = `No puede ser menor a lo que ya pagaron (${formatPrice(alreadyPaid)}).`
    if (!existing && total && alreadyPaid > total) found.deposit = 'No puede ser mayor al precio total.'
    const deliveryAt = combineDateTime(draft.day, draft.time)
    if (draft.day && draft.time && !deliveryAt) found.time = 'Revisa la fecha y la hora.'

    setErrors(found)
    if (Object.keys(found).length > 0 || !deliveryAt) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus())
      return
    }

    const input: OrderInput = {
      customer: { name: draft.name.trim(), phone: draft.phone.trim(), channel: draft.channel },
      lines: linesToInput(draft.lines),
      design: draft.design.trim(),
      deliveryAt,
      delivery: draft.method === 'delivery' ? { method: 'delivery', address: draft.address.trim() } : { method: 'pickup' },
      totalPrice: total,
    }

    // Si falla, el aviso de error aparece arriba y el formulario se queda como estaba.
    setSaving(true)
    const saved = existing ? await updateOrder(existing.id, input, existing.version) : await createOrder({ ...input, lines: newLinesToInput(draft.lines), deposit: toNumber(draft.deposit), requestId: request?.id }, draft.photo)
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

  function saveLine(product: Product, quantity: number, optionIds: string[], previous: LineDraft | undefined) {
    const line = draftFromChoice(product, quantity, optionIds, previous)
    setDraft((d) => ({ ...d, lines: previous ? d.lines.map((l) => (l.key === previous.key ? line : l)) : [...d.lines, line] }))
    setErrors((e) => ({ ...e, lines: undefined }))
    setView({ name: 'form' })
  }

  function removeLine(key: string) {
    setDraft((d) => ({ ...d, lines: d.lines.filter((l) => l.key !== key) }))
    setErrors((e) => ({ ...e, lines: undefined }))
  }

  if (view.name === 'pick') {
    return (
      <ProductPicker
        status={products.status}
        onRetry={products.retry}
        products={products.products}
        onPick={(product) => setView({ name: 'customize', product })}
        onClose={() => setView({ name: 'form' })}
      />
    )
  }
  if (view.name === 'customize') {
    const { product, editing } = view
    return (
      <LineCustomizer
        product={product}
        initialQuantity={editing?.quantity}
        initialOptionIds={editing?.optionIds}
        editing={editing !== undefined}
        onSave={(quantity, optionIds) => saveLine(product, quantity, optionIds, editing)}
        // Al editar se regresa al pedido; al agregar, a la lista para escoger otro.
        onClose={() => setView(editing ? { name: 'form' } : { name: 'pick' })}
      />
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title={existing ? 'Editar pedido' : 'Nuevo pedido'} fallback={request ? `/solicitud/${encodeURIComponent(request.id)}` : '/'} />

      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-8 *:shrink-0 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:content-start lg:items-start lg:max-w-6xl lg:gap-x-8 lg:px-8"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <FormSection title="Cliente">
          <Field label="Nombre" htmlFor="nombre" error={errors.name}>
            <TextInput id="nombre" autoComplete="off" value={draft.name} invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <Field label="Teléfono (opcional)" htmlFor="telefono">
            <TextInput id="telefono" type="tel" inputMode="tel" autoComplete="off" value={draft.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          {/* Un pedido del link no cambia de canal, así que no se ofrece escogerlo. */}
          {draft.channel === 'link' ? (
            <p className="text-label font-normal text-ink-muted">Pidió desde tu link.</p>
          ) : (
            <Choice
              label="¿Por dónde pidió?"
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

        <FormSection title="Productos">
          <LineList
            lines={draft.lines}
            emptyText="Este pedido aún no tiene productos."
            problem={(line) => (isOrphan(line) ? 'Este producto ya no existe.' : undefined)}
            error={errors.lines}
            canAdd={draft.lines.length < MAX_LINES}
            onAdd={() => setView({ name: 'pick' })}
            onEdit={(line) => {
              const product = products.products.find((p) => p.id === line.productId)
              if (product) setView({ name: 'customize', product, editing: line })
            }}
            canEdit={(line) => products.products.some((p) => p.id === line.productId)}
            onRemove={removeLine}
          />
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
          <Field label="Detalles del diseño (opcional)" htmlFor="diseno">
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

        {/* En computadora el pago y el botón de guardar van a la derecha y no se mueven al bajar. */}
        <div className="flex flex-col gap-8 lg:sticky lg:top-0 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:rounded-lg lg:border lg:border-line lg:bg-surface lg:p-5">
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
              productsTotal={productsTotal}
              fee={draft.method === 'delivery' ? deliveryFee : 0}
              suggested={suggested}
              hasOldLines={draft.lines.some((d) => d.line.unitPrice === null)}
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
        </div>
      </form>
    </div>
  )
}

/* ---------- Piezas del formulario ---------- */

/** El precio sugerido: la suma de los productos más el envío, con su desglose. */
function SuggestedPrice({
  productsTotal,
  fee,
  suggested,
  hasOldLines,
  total,
  onUse,
}: {
  productsTotal: number
  /** undefined si no se pudo saber cuánto cuesta el envío. */
  fee: number | undefined
  suggested: number | undefined
  hasOldLines: boolean
  total: number
  onUse: () => void
}) {
  if (suggested === undefined) return <p className="text-caption text-ink-muted">Agrega productos para ver el precio sugerido.</p>

  return (
    <div className="flex flex-col gap-1 rounded-md bg-primary-soft px-4 py-3 text-primary-ink">
      <div className="flex justify-between gap-3 text-label font-normal">
        <span>Productos</span>
        <span>{formatPrice(productsTotal)}</span>
      </div>
      {fee !== 0 && (
        <div className="flex justify-between gap-3 text-label font-normal">
          <span>Envío</span>
          <span>{fee === undefined ? 'No se pudo cargar' : formatPrice(fee)}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-label">Precio sugerido</span>
        <span className="text-amount">{formatPrice(suggested)}</span>
      </div>
      {hasOldLines && <p className="text-caption">Algunos productos no tienen precio guardado y no se suman al sugerido.</p>}
      {total !== suggested && (
        <button type="button" onClick={onUse} className="mt-1 self-start text-label underline underline-offset-2">
          Usar el sugerido ({formatPrice(suggested)})
        </button>
      )}
    </div>
  )
}
