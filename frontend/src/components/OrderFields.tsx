import { useId, useState, type ReactNode } from 'react'
import type { Tier } from '../types/order'
import type { DecorationLevel, FlavorOption, PriceList } from '../types/prices'
import { formatPrice } from '../utils/payments'
import { emptyProduct, type ProductDraft } from '../utils/productDraft'
import { DECORATION_LABELS, findOption } from '../utils/quote'
import { PlusIcon, TrashIcon } from './icons'
import { Choice, Field, inputClass, SecondaryButton, Stepper, TextInput } from './ui'

/*
  Las partes del pedido que comparten el formulario de la pastelería y el
  formulario público para clientes: productos, sabores, decoración y extras.
*/

/* ---------- Campos ---------- */

export function FormSection({ title, children }: { title: string; children: ReactNode }) {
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
export function ExtrasPicker({ priceList, selected, onChange }: { priceList: PriceList | undefined; selected: string[]; onChange: (extras: string[]) => void }) {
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

/** La lista de productos con el botón para agregar otro. */
export function ProductsFields({ products, priceList, onChange }: { products: ProductDraft[]; priceList: PriceList | undefined; onChange: (products: ProductDraft[]) => void }) {
  return (
    <>
      {products.map((product, i) => (
        <ProductEditor
          key={product.key}
          product={product}
          index={i}
          count={products.length}
          priceList={priceList}
          onChange={(change) => onChange(products.map((p) => (p.key === product.key ? { ...p, ...change } : p)))}
          onRemove={() => onChange(products.filter((p) => p.key !== product.key))}
        />
      ))}
      <SecondaryButton type="button" onClick={() => onChange([...products, emptyProduct()])}>
        <PlusIcon size={18} strokeWidth={2.5} />
        Agregar otro producto
      </SecondaryButton>
    </>
  )
}

/** Sencilla, media o elaborada, con el cargo de cada una si la lista ya cargó. */
export function DecorationField({ value, priceList, onChange }: { value: DecorationLevel; priceList: PriceList | undefined; onChange: (value: DecorationLevel) => void }) {
  return (
    <Choice
      label="Decoración"
      value={value}
      onChange={onChange}
      options={(['simple', 'medium', 'elaborate'] as const).map((level) => ({
        value: level,
        label: priceList && priceList.decoration[level] > 0 ? `${DECORATION_LABELS[level]} +${formatPrice(priceList.decoration[level])}` : DECORATION_LABELS[level],
      }))}
    />
  )
}

export function ProductEditor({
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
