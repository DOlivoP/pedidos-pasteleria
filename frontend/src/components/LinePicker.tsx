import { useMemo, useState } from 'react'
import type { OptionGroup, Product } from '../types/product'
import { choose, priceLabel } from '../utils/linePrice'
import { lineOptions, lineSubtotal, lineTitle } from '../utils/lines'
import { previewLine, toggleOption, type LineDraft } from '../utils/orderLines'
import { formatPrice } from '../utils/payments'
import { ImageIcon, PlusIcon, SearchIcon, StoreIcon } from './icons'
import { StoredPhoto } from './photos'
import { ListSkeleton, LoadError, StateMessage } from './states'
import { BackHeader, ChipButton, inputClass, PrimaryButton, SecondaryButton, Stepper } from './ui'

/*
  Los renglones de un pedido o de una solicitud: la lista con sus precios, y las dos vistas para
  agregar uno, escoger el producto y personalizarlo. Las usan el formulario de pedido y el link.
*/

const ALL = ''

/** "Agregar producto": la lista con búsqueda y filtro por categoría. */
export function ProductPicker({
  status,
  onRetry,
  products,
  onPick,
  onClose,
  emptyHint = 'El administrador puede agregarlos en Ajustes.',
}: {
  status: 'loading' | 'ready' | 'error'
  onRetry: () => void
  products: Product[]
  onPick: (product: Product) => void
  onClose: () => void
  /** Qué decir cuando no hay productos. */
  emptyHint?: string
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(ALL)
  const categories = useMemo(() => [...new Set(products.map((p) => p.category.trim()).filter(Boolean))], [products])
  const text = query.trim().toLocaleLowerCase('es-MX')
  const shown = products.filter((p) => (category === ALL || p.category.trim() === category) && (!text || p.name.toLocaleLowerCase('es-MX').includes(text)))

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Agregar producto" onBack={onClose} />
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        {status === 'loading' ? (
          <ListSkeleton label="Cargando los productos…" />
        ) : status === 'error' ? (
          <LoadError onRetry={onRetry} title="No pudimos cargar los productos" message="Revisa tu conexión e intenta de nuevo. Lo que llevas del pedido sigue aquí." />
        ) : products.length === 0 ? (
          <StateMessage icon={<StoreIcon size={28} />} title="Todavía no tienes productos">
            {emptyHint}
          </StateMessage>
        ) : (
          <>
            <label className="relative block">
              <span className="sr-only">Buscar producto</span>
              <SearchIcon size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-muted" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar producto" className={`${inputClass} pl-11`} />
            </label>
            {categories.length > 1 && (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Categoría">
                {[ALL, ...categories].map((c) => (
                  <ChipButton key={c} selected={category === c} onClick={() => setCategory(c)}>
                    {c || 'Todos'}
                  </ChipButton>
                ))}
              </div>
            )}
            {shown.length === 0 ? (
              <p className="py-6 text-center text-ink-muted">No encontramos ese producto.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {shown.map((product) => (
                  <li key={product.id}>
                    <button type="button" onClick={() => onPick(product)} className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-3 text-left">
                      {product.photoId ? (
                        <StoredPhoto id={product.photoId} alt="" className="size-14 shrink-0 rounded-md" />
                      ) : (
                        <span className="flex size-14 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-ink">
                          <ImageIcon size={24} />
                        </span>
                      )}
                      <span className="min-w-0 grow">
                        <span className="block truncate font-bold">{product.name}</span>
                        <span className="block text-label font-normal text-ink-muted">{priceLabel(product)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  )
}

/**
 * "Personalizar producto": las opciones por grupo y la cantidad. Si falta un grupo obligatorio
 * lo dice al guardar, en lugar de apagar el botón sin explicar por qué.
 */
export function LineCustomizer({
  product,
  initialQuantity = 1,
  initialOptionIds = [],
  editing,
  onSave,
  onClose,
}: {
  product: Product
  initialQuantity?: number
  initialOptionIds?: string[]
  editing: boolean
  onSave: (quantity: number, optionIds: string[]) => void
  onClose: () => void
}) {
  // Solo las opciones que todavía existen en el producto.
  const [optionIds, setOptionIds] = useState(() => choose(product, initialOptionIds).chosen.map((c) => c.option.id))
  const [quantity, setQuantity] = useState(initialQuantity)
  const [missing, setMissing] = useState<string[]>([])
  const subtotal = lineSubtotal(previewLine(product, quantity, optionIds)) ?? 0
  // Mientras falte la opción que pone el precio, como el tamaño, el total todavía no es el bueno.
  const priced = !choose(product, optionIds).missing.some((g) => g.setsPrice)

  function toggle(group: OptionGroup, optionId: string) {
    setMissing((m) => m.filter((id) => id !== group.id))
    setOptionIds((ids) => toggleOption(ids, group, optionId))
  }

  function save() {
    const lacking = choose(product, optionIds).missing
    if (lacking.length > 0) {
      setMissing(lacking.map((g) => g.id))
      requestAnimationFrame(() => document.getElementById(`grupo-${lacking[0].id}`)?.scrollIntoView({ block: 'center' }))
      return
    }
    onSave(quantity, optionIds)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Personalizar producto" onBack={onClose} />
      <main className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        <div>
          <h2 className="font-heading text-section">{product.name}</h2>
          {product.description && <p className="text-label font-normal text-ink-muted">{product.description}</p>}
        </div>
        <OptionGroupsField product={product} optionIds={optionIds} missing={missing} onToggle={toggle} />
        <Stepper id="cantidad" label="Cantidad" value={quantity} onChange={setQuantity} min={1} max={999} />
      </main>
      <div className="shrink-0 p-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))]">
        <PrimaryButton onClick={save}>
          {editing ? 'Guardar cambios' : 'Agregar al pedido'}
          {priced && ` · ${formatPrice(subtotal)}`}
        </PrimaryButton>
      </div>
    </div>
  )
}

/**
 * Los renglones, cada uno con su precio y sus opciones. `problem` marca uno que no se puede
 * guardar así, como uno cuyo producto ya se borró o al que le falta el tamaño. Ese no muestra
 * precio, porque todavía no es el bueno.
 */
export function LineList({
  lines,
  emptyText,
  problem,
  error,
  canAdd,
  onAdd,
  onEdit,
  canEdit,
  onRemove,
}: {
  lines: LineDraft[]
  emptyText: string
  problem: (line: LineDraft) => string | undefined
  error: string | undefined
  canAdd: boolean
  onAdd: () => void
  onEdit: (line: LineDraft) => void
  canEdit: (line: LineDraft) => boolean
  onRemove: (key: string) => void
}) {
  return (
    <>
      {lines.length === 0 ? (
        <p className="rounded-md border border-dashed border-line-strong px-4 py-5 text-center text-ink-muted">{emptyText}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lines.map((draft) => {
            const subtotal = lineSubtotal(draft.line)
            const options = lineOptions(draft.line.options)
            const issue = problem(draft)
            return (
              <li key={draft.key} className={`rounded-lg border bg-surface p-3 ${issue ? 'border-unpaid' : 'border-line'}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-bold">{lineTitle(draft.line)}</span>
                  {subtotal !== null && !issue && <span>{formatPrice(subtotal)}</span>}
                </div>
                {options && <div className="text-label font-normal text-ink-muted">{options}</div>}
                {issue && <div className="text-label text-unpaid">{issue}</div>}
                <div className="mt-1 flex justify-end gap-1">
                  {canEdit(draft) && (
                    <button type="button" onClick={() => onEdit(draft)} className="h-11 px-3 text-label text-primary-ink">
                      Editar
                    </button>
                  )}
                  <button type="button" onClick={() => onRemove(draft.key)} className="h-11 px-3 text-label text-unpaid">
                    Quitar
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {canAdd && (
        <SecondaryButton type="button" onClick={onAdd} data-invalid={error ? 'true' : undefined}>
          <PlusIcon size={18} strokeWidth={2.5} />
          {lines.length === 0 ? 'Agregar producto' : 'Agregar otro producto'}
        </SecondaryButton>
      )}
      {error && (
        <p role="alert" className="-mt-2 text-label text-unpaid">
          {error}
        </p>
      )}
    </>
  )
}

/**
 * Las opciones de un producto, por grupo, como botones. `missing` son los grupos obligatorios
 * que faltan; esos muestran el aviso. Lo usan el formulario de pedido y el link.
 */
export function OptionGroupsField({
  product,
  optionIds,
  missing,
  onToggle,
}: {
  product: Product
  optionIds: readonly string[]
  missing: readonly string[]
  onToggle: (group: OptionGroup, optionId: string) => void
}) {
  return (
    <>
      {product.groups.map((group) => (
        <div key={group.id} id={`grupo-${group.id}`} className="flex flex-col gap-2" role="group" aria-label={group.name}>
          <div className="text-label">
            {group.name} <span className="font-normal text-ink-muted">· {group.required ? 'obligatorio' : 'opcional'}{group.multiple ? ' (puedes elegir una o más opciones)' : ''}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {group.options.map((option) => (
              <ChipButton key={option.id} selected={optionIds.includes(option.id)} onClick={() => onToggle(group, option.id)}>
                {option.name}
                {group.setsPrice ? ` · ${formatPrice(option.price)}` : option.price > 0 ? ` · +${formatPrice(option.price)}` : ''}
              </ChipButton>
            ))}
          </div>
          {missing.includes(group.id) && (
            <p role="alert" className="text-label text-unpaid">
              Escoge una opción.
            </p>
          )}
        </div>
      ))}
    </>
  )
}
