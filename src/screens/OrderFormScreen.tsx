import { useState, type ReactNode } from 'react'
import { PlusIcon, TrashIcon } from '../components/icons'
import { BackHeader, Choice, Field, inputClass, PrimaryButton, SecondaryButton, Stepper, TextInput } from '../components/ui'
import { goBack, navigate } from '../router'
import { useOrders } from '../store/context'
import type { Channel, Order, OrderInput, OrderItem, Tier } from '../types/order'
import { combineDateTime, dateKey, timeKey } from '../utils/dates'
import { newId } from '../utils/orders'
import { formatPrice, getPaymentSummary } from '../utils/payments'

/* ---------- Borrador del formulario ---------- */

type ProductDraft = {
  key: string
  kind: 'cake' | 'cupcake'
  cakeSize: 'people' | 'individual'
  people: number
  shape: 'round' | 'sheet'
  tiers: Tier[]
  quantity: number
  flavor: string
  filling: string
}

type Draft = {
  name: string
  phone: string
  channel: Channel
  products: ProductDraft[]
  design: string
  day: string
  time: string
  method: 'delivery' | 'pickup'
  address: string
  total: string
  deposit: string
}

type Errors = Partial<Record<'name' | 'day' | 'time' | 'address' | 'total', string>>

function emptyProduct(): ProductDraft {
  return { key: newId(), kind: 'cake', cakeSize: 'people', people: 20, shape: 'round', tiers: [{ flavor: '', filling: '' }], quantity: 12, flavor: '', filling: '' }
}

function toDraft(product: OrderItem): ProductDraft {
  const base = emptyProduct()
  switch (product.kind) {
    case 'cake':
      return { ...base, people: product.people, shape: product.shape, tiers: product.tiers.map((t) => ({ ...t })) }
    case 'individual':
      return { ...base, cakeSize: 'individual', quantity: product.quantity, flavor: product.flavor, filling: product.filling }
    case 'cupcake':
      return { ...base, kind: 'cupcake', quantity: product.quantity, flavor: product.flavor, filling: product.filling }
  }
}

function fromDraft(d: ProductDraft): OrderItem {
  const flavor = d.flavor.trim()
  const filling = d.filling.trim()
  if (d.kind === 'cupcake') return { kind: 'cupcake', quantity: d.quantity, flavor, filling }
  if (d.cakeSize === 'individual') return { kind: 'individual', quantity: d.quantity, flavor, filling }
  return { kind: 'cake', people: d.people, shape: d.shape, tiers: d.tiers.map((t) => ({ flavor: t.flavor.trim(), filling: t.filling.trim() })) }
}

function initialDraft(order: Order | undefined, day: string | undefined): Draft {
  if (!order) {
    return {
      name: '', phone: '', channel: 'whatsapp', products: [emptyProduct()], design: '',
      day: day ?? dateKey(new Date()), time: '', method: 'delivery', address: '', total: '', deposit: '',
    }
  }
  return {
    name: order.customer.name,
    phone: order.customer.phone,
    channel: order.customer.channel,
    products: order.items.map(toDraft),
    design: order.design,
    day: dateKey(order.deliveryAt),
    time: timeKey(order.deliveryAt),
    method: order.delivery.method,
    address: order.delivery.method === 'delivery' ? order.delivery.address : '',
    total: String(order.totalPrice),
    deposit: '',
  }
}

const toNumber = (text: string) => Number(text.replace(/[^\d]/g, '')) || 0

/* ---------- Pantalla ---------- */

export function OrderFormScreen({ orderId, day }: { orderId?: string; day?: string }) {
  const { getOrder, status } = useOrders()
  const existing = orderId ? getOrder(orderId) : undefined

  // Al editar, se espera a que llegue el pedido antes de llenar el formulario.
  if (orderId && !existing) {
    return (
      <div className="flex h-full flex-col">
        <BackHeader title="Editar pedido" />
        <p className="m-4 rounded-lg border border-borde bg-superficie px-4 py-6 text-center text-tinta-suave">
          {status === 'loading' ? 'Cargando el pedido…' : 'No encontramos este pedido.'}
        </p>
      </div>
    )
  }
  return <OrderForm existing={existing} day={day} />
}

function OrderForm({ existing, day }: { existing: Order | undefined; day: string | undefined }) {
  const { createOrder, updateOrder } = useOrders()
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => initialDraft(existing, day))
  const [errors, setErrors] = useState<Errors>({})

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }))
  }
  const setProduct = (key: string, change: Partial<ProductDraft>) =>
    setDraft((d) => ({ ...d, products: d.products.map((p) => (p.key === key ? { ...p, ...change } : p)) }))

  const total = toNumber(draft.total)
  const alreadyPaid = existing ? existing.totalPrice - getPaymentSummary(existing).remaining : toNumber(draft.deposit)
  const remaining = Math.max(0, total - alreadyPaid)

  const submit = async () => {
    if (saving) return
    const found: Errors = {}
    if (!draft.name.trim()) found.name = 'Escribe el nombre del cliente.'
    if (!draft.day) found.day = 'Escoge el día.'
    if (!draft.time) found.time = 'Escoge la hora.'
    if (draft.method === 'delivery' && !draft.address.trim()) found.address = 'Escribe a dónde se lleva.'
    if (!total) found.total = 'Escribe el precio.'
    const deliveryAt = combineDateTime(draft.day, draft.time)
    if (draft.day && draft.time && !deliveryAt) found.time = 'Revisa la fecha y la hora.'

    setErrors(found)
    if (Object.keys(found).length > 0 || !deliveryAt) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    const input: OrderInput = {
      customer: { name: draft.name.trim(), phone: draft.phone.trim(), channel: draft.channel },
      items: draft.products.map(fromDraft),
      design: draft.design.trim(),
      deliveryAt,
      delivery: draft.method === 'delivery' ? { method: 'delivery', address: draft.address.trim() } : { method: 'pickup' },
      totalPrice: total,
    }

    // Si falla, el aviso de error aparece arriba y el formulario se queda como estaba.
    setSaving(true)
    const saved = existing ? await updateOrder(existing.id, input) : await createOrder({ ...input, deposit: toNumber(draft.deposit) })
    if (!saved) {
      setSaving(false)
      return
    }

    if (existing) goBack(`/pedido/${encodeURIComponent(saved.id)}`)
    else navigate(`/pedido/${encodeURIComponent(saved.id)}`, { replace: true })
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title={existing ? 'Editar pedido' : 'Nuevo pedido'} />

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
        </FormSection>

        <FormSection title={draft.products.length > 1 ? 'Productos' : 'Producto'}>
          {draft.products.map((product, i) => (
            <ProductEditor
              key={product.key}
              product={product}
              index={i}
              count={draft.products.length}
              onChange={(change) => setProduct(product.key, change)}
              onRemove={() => set('products', draft.products.filter((p) => p.key !== product.key))}
            />
          ))}
          <SecondaryButton type="button" onClick={() => set('products', [...draft.products, emptyProduct()])}>
            <PlusIcon size={18} strokeWidth={2.5} />
            Agregar otro producto
          </SecondaryButton>
        </FormSection>

        <FormSection title="Diseño">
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
              <MoneyInput id="total" value={draft.total} invalid={!!errors.total} onChange={(v) => set('total', v)} />
            </Field>
            {existing ? (
              <Field label="Ya pagaron">
                <div className="flex h-12 items-center px-1 text-tinta-suave">{formatPrice(alreadyPaid)}</div>
              </Field>
            ) : (
              <Field label="Anticipo recibido" htmlFor="anticipo">
                <MoneyInput id="anticipo" value={draft.deposit} onChange={(v) => set('deposit', v)} />
              </Field>
            )}
          </div>
          <div className="flex items-center justify-between rounded-md border border-borde bg-superficie px-4 py-3">
            <span>Falta cobrar</span>
            <span className="text-monto">{formatPrice(remaining)}</span>
          </div>
          {existing && <div className="-mt-2 text-detalle text-tinta-suave">Los pagos nuevos se registran desde el detalle del pedido.</div>}
        </FormSection>

        <PrimaryButton type="submit" disabled={saving}>
          {saving ? 'Guardando…' : existing ? 'Guardar cambios' : 'Guardar pedido'}
        </PrimaryButton>
      </form>
    </div>
  )
}

/* ---------- Piezas del formulario ---------- */

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-titulos text-titulo-seccion">{title}</h2>
      {children}
    </section>
  )
}

function MoneyInput({ id, value, onChange, invalid }: { id: string; value: string; onChange: (value: string) => void; invalid?: boolean }) {
  return (
    <div className={`flex h-12 items-center gap-1 rounded-md border-[1.5px] bg-superficie px-4 ${invalid ? 'border-sin-pago' : 'border-borde-control'}`}>
      <span className="text-tinta-suave" aria-hidden="true">
        $
      </span>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))}
        className="h-11 min-w-0 grow bg-transparent text-tinta outline-none"
      />
    </div>
  )
}

function FlavorFields({ idPrefix, flavor, filling, onChange }: { idPrefix: string; flavor: string; filling: string; onChange: (change: { flavor?: string; filling?: string }) => void }) {
  return (
    <>
      <Field label="Sabor" htmlFor={`${idPrefix}-sabor`}>
        <TextInput id={`${idPrefix}-sabor`} value={flavor} onChange={(e) => onChange({ flavor: e.target.value })} />
      </Field>
      <Field label="Relleno" htmlFor={`${idPrefix}-relleno`}>
        <TextInput id={`${idPrefix}-relleno`} value={filling} onChange={(e) => onChange({ filling: e.target.value })} />
      </Field>
    </>
  )
}

function ProductEditor({
  product,
  index,
  count,
  onChange,
  onRemove,
}: {
  product: ProductDraft
  index: number
  count: number
  onChange: (change: Partial<ProductDraft>) => void
  onRemove: () => void
}) {
  const id = product.key
  const setTiers = (floors: number) => {
    const tiers = Array.from({ length: floors }, (_, i) => product.tiers[i] ?? { flavor: '', filling: '' })
    onChange({ tiers })
  }
  const setTier = (i: number, change: Partial<Tier>) => onChange({ tiers: product.tiers.map((t, j) => (j === i ? { ...t, ...change } : t)) })

  return (
    <div className={`flex flex-col gap-4 ${count > 1 ? 'rounded-lg border border-borde bg-superficie/60 p-3' : ''}`}>
      {count > 1 && (
        <div className="flex items-center justify-between">
          <span className="font-bold">Producto {index + 1}</span>
          <button type="button" onClick={onRemove} className="inline-flex h-10 items-center gap-1 px-2 text-etiqueta text-sin-pago">
            <TrashIcon size={18} />
            Quitar
          </button>
        </div>
      )}

      <Choice
        label="Tipo"
        value={product.kind}
        onChange={(kind) => onChange({ kind, quantity: kind === 'cupcake' ? 12 : 6 })}
        options={[
          { value: 'cake', label: 'Pastel' },
          { value: 'cupcake', label: 'Cupcakes' },
        ]}
      />

      {product.kind === 'cake' && (
        <Choice
          label="Tamaño"
          value={product.cakeSize}
          onChange={(cakeSize) => onChange({ cakeSize, quantity: 6 })}
          options={[
            { value: 'people', label: 'Por personas' },
            { value: 'individual', label: 'Individual' },
          ]}
        />
      )}

      {product.kind === 'cake' && product.cakeSize === 'people' ? (
        <>
          <Stepper id={`${id}-personas`} label="Personas" value={product.people} min={5} max={250} step={5} hint="De 5 en 5, hasta 250." onChange={(people) => onChange({ people })} />
          <Choice
            label="Forma"
            value={product.shape}
            onChange={(shape) => onChange({ shape })}
            options={[
              { value: 'round', label: 'Redondo' },
              { value: 'sheet', label: 'Plancha' },
            ]}
          />
          <Stepper id={`${id}-pisos`} label="Pisos" value={product.tiers.length} min={1} max={5} onChange={setTiers} />
          {product.tiers.map((tier, i) => (
            <div key={i} className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie p-4">
              {product.tiers.length > 1 && (
                <div className="flex items-baseline justify-between">
                  <span className="font-bold">Piso {i + 1}</span>
                  <span className="text-detalle text-tinta-suave">{i === 0 ? 'el de abajo' : i === product.tiers.length - 1 ? 'el de arriba' : 'en medio'}</span>
                </div>
              )}
              <FlavorFields idPrefix={`${id}-piso${i}`} flavor={tier.flavor} filling={tier.filling} onChange={(change) => setTier(i, change)} />
            </div>
          ))}
        </>
      ) : (
        <>
          <Stepper
            id={`${id}-cantidad`}
            label="Cantidad"
            value={product.quantity}
            min={1}
            max={500}
            step={product.kind === 'cupcake' ? 6 : 1}
            hint={product.kind === 'cupcake' ? 'Los botones van de 6 en 6.' : undefined}
            onChange={(quantity) => onChange({ quantity })}
          />
          <FlavorFields idPrefix={id} flavor={product.flavor} filling={product.filling} onChange={onChange} />
        </>
      )}
    </div>
  )
}
