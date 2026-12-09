import { useId, useMemo, useState, type ReactNode } from 'react'
import { PlusIcon, TrashIcon } from '../components/icons'
import { MissingOrder } from '../components/states'
import { BackHeader, Choice, Field, inputClass, MoneyInput, PrimaryButton, SecondaryButton, Stepper, TextInput } from '../components/ui'
import { goBack, navigate } from '../router'
import { useOrders, usePrices } from '../store/context'
import type { Channel, Order, OrderInput, OrderItem, Tier } from '../types/order'
import type { DecorationLevel, FlavorOption, PriceList } from '../types/prices'
import { combineDateTime, dateKey, timeKey } from '../utils/dates'
import { newId } from '../utils/orders'
import { formatPrice, totalPaid } from '../utils/payments'
import { DECORATION_LABELS, findOption, quoteOrder } from '../utils/quote'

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
  decoration: DecorationLevel
  extras: string[]
  design: string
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
      name: '', phone: '', channel: 'whatsapp', products: [emptyProduct()], decoration: 'simple', extras: [], design: '',
      day: day ?? dateKey(new Date()), time: '', method: 'delivery', address: '', total: '', priceTouched: false, deposit: '',
    }
  }
  return {
    name: order.customer.name,
    phone: order.customer.phone,
    channel: order.customer.channel,
    products: order.items.map(toDraft),
    decoration: order.decoration,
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
  }
}

const toNumber = (text: string) => Number(text.replace(/[^\d]/g, '')) || 0

/* ---------- Pantalla ---------- */

export function OrderFormScreen({ orderId, day }: { orderId?: string; day?: string }) {
  const { getOrder } = useOrders()
  const existing = orderId ? getOrder(orderId) : undefined

  // Al editar, se espera a que llegue el pedido antes de llenar el formulario.
  if (orderId && !existing) return <MissingOrder title="Editar pedido" />
  return <OrderForm existing={existing} day={day} />
}

function OrderForm({ existing, day }: { existing: Order | undefined; day: string | undefined }) {
  const { createOrder, updateOrder } = useOrders()
  const prices = usePrices()
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => initialDraft(existing, day))
  const [errors, setErrors] = useState<Errors>({})

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }))
  }
  const setProduct = (key: string, change: Partial<ProductDraft>) =>
    setDraft((d) => ({ ...d, products: d.products.map((p) => (p.key === key ? { ...p, ...change } : p)) }))

  const items = useMemo(() => draft.products.map(fromDraft), [draft.products])
  const quote = useMemo(
    () => (prices.priceList ? quoteOrder({ items, decoration: draft.decoration, extras: draft.extras, delivery: draft.method === 'delivery' ? { method: 'delivery', address: '' } : { method: 'pickup' } }, prices.priceList) : undefined),
    [items, draft.decoration, draft.extras, draft.method, prices.priceList],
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
      decoration: draft.decoration,
      extras: draft.extras,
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
              priceList={prices.priceList}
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
          <Choice
            label="Decoración"
            value={draft.decoration}
            onChange={(v) => set('decoration', v)}
            options={(['simple', 'medium', 'elaborate'] as const).map((level) => ({
              value: level,
              label: prices.priceList && prices.priceList.decoration[level] > 0 ? `${DECORATION_LABELS[level]} +${formatPrice(prices.priceList.decoration[level])}` : DECORATION_LABELS[level],
            }))}
          />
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
            <span>Falta cobrar</span>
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

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-heading text-section">{title}</h2>
      {children}
    </section>
  )
}

function FlavorFields({
  idPrefix,
  flavor,
  filling,
  unit,
  priceList,
  onChange,
}: {
  idPrefix: string
  flavor: string
  filling: string
  /** "persona" o "pieza": cómo se cobra el cargo extra. */
  unit: string
  priceList: PriceList | undefined
  onChange: (change: { flavor?: string; filling?: string }) => void
}) {
  return (
    <>
      <CatalogField id={`${idPrefix}-sabor`} label="Sabor" emptyLabel="Escoge un sabor" options={priceList?.flavors} unit={unit} value={flavor} onChange={(v) => onChange({ flavor: v })} />
      <CatalogField id={`${idPrefix}-relleno`} label="Relleno" emptyLabel="Sin relleno" options={priceList?.fillings} unit={unit} value={filling} onChange={(v) => onChange({ filling: v })} />
    </>
  )
}

const OTHER = '__otro__'

/**
 * Un sabor o relleno: se escoge de la lista de precios, o "Otro" para escribir
 * uno que no está (ese no cobra extra). Sin lista (cargando o con error) es un campo de texto.
 */
function CatalogField({
  id,
  label,
  emptyLabel,
  options,
  unit,
  value,
  onChange,
}: {
  id: string
  label: string
  emptyLabel: string
  options: FlavorOption[] | undefined
  unit: string
  value: string
  onChange: (value: string) => void
}) {
  const known = options ? findOption(options, value) : undefined
  const [other, setOther] = useState(() => value.trim() !== '' && !known)
  const otherId = useId()

  if (!options) {
    return (
      <Field label={label} htmlFor={id}>
        <TextInput id={id} value={value} onChange={(e) => onChange(e.target.value)} />
      </Field>
    )
  }

  return (
    <Field label={label} htmlFor={id} hint={other ? 'No está en la lista de precios, así que no suma al precio sugerido.' : undefined}>
      <select
        id={id}
        value={other ? OTHER : (known?.name ?? '')}
        onChange={(e) => {
          const next = e.target.value
          setOther(next === OTHER)
          onChange(next === OTHER ? '' : next)
        }}
        className={`${inputClass} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%234b5563%22 stroke-width=%222.5%22><path d=%22M6 9l6 6 6-6%22/></svg>')] bg-[right_16px_center] bg-no-repeat pr-10`}
      >
        <option value="">{emptyLabel}</option>
        {options.map((o) => (
          <option key={o.name} value={o.name}>
            {o.extraPerPortion > 0 ? `${o.name} (+${formatPrice(o.extraPerPortion)} por ${unit})` : o.name}
          </option>
        ))}
        <option value={OTHER}>Otro…</option>
      </select>
      {other && <TextInput id={otherId} aria-label={`${label} que no está en la lista`} placeholder="Escribe cuál" value={value} onChange={(e) => onChange(e.target.value)} className="mt-2" />}
    </Field>
  )
}

/** Botones para prender y apagar los extras de la lista de precios. */
function ExtrasPicker({ priceList, selected, onChange }: { priceList: PriceList | undefined; selected: string[]; onChange: (extras: string[]) => void }) {
  const listed = priceList?.extras ?? []
  // Un extra guardado que ya no está en la lista se sigue mostrando para no perderlo al editar.
  const missing = selected.filter((name) => !listed.some((e) => e.name === name))
  const rows = [...listed.map((e) => ({ name: e.name, detail: `+${formatPrice(e.price)}` })), ...missing.map((name) => ({ name, detail: 'ya no está en la lista' }))]
  if (rows.length === 0) return null

  return (
    <div className="flex flex-col gap-1" role="group" aria-label="Extras">
      <div className="text-label">Extras</div>
      <div className="flex flex-wrap gap-2">
        {rows.map(({ name, detail }) => {
          const on = selected.includes(name)
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((n) => n !== name) : [...selected, name])}
              className={`flex min-h-11 items-center gap-1.5 rounded-md px-3 text-label text-ink ${on ? 'border-2 border-primary bg-primary-soft' : 'border-[1.5px] border-line-strong bg-surface'}`}
            >
              {name}
              <span className="font-normal text-ink-muted">{detail}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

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
        <summary className="cursor-pointer py-1 font-bold">Ver cómo se calcula</summary>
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

function ProductEditor({
  product,
  index,
  count,
  priceList,
  onChange,
  onRemove,
}: {
  product: ProductDraft
  index: number
  count: number
  priceList: PriceList | undefined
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
    <div className={`flex flex-col gap-4 ${count > 1 ? 'rounded-lg border border-line bg-surface/60 p-3' : ''}`}>
      {count > 1 && (
        <div className="flex items-center justify-between">
          <span className="font-bold">Producto {index + 1}</span>
          <button type="button" onClick={onRemove} className="inline-flex h-10 items-center gap-1 px-2 text-label text-unpaid">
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
            <div key={i} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
              {product.tiers.length > 1 && (
                <div className="flex items-baseline justify-between">
                  <span className="font-bold">Piso {i + 1}</span>
                  <span className="text-caption text-ink-muted">{i === 0 ? 'el de abajo' : i === product.tiers.length - 1 ? 'el de arriba' : 'en medio'}</span>
                </div>
              )}
              <FlavorFields idPrefix={`${id}-piso${i}`} unit="persona" priceList={priceList} flavor={tier.flavor} filling={tier.filling} onChange={(change) => setTier(i, change)} />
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
          <FlavorFields idPrefix={id} unit="pieza" priceList={priceList} flavor={product.flavor} filling={product.filling} onChange={onChange} />
        </>
      )}
    </div>
  )
}
