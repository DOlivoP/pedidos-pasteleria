import { useState } from 'react'
import { ImageIcon } from '../../components/icons'
import { OptionGroupsField } from '../../components/LinePicker'
import { StoredPhoto } from '../../components/photos'
import { BackHeader, PrimaryButton, Stepper } from '../../components/ui'
import type { CatalogModel } from '../../types/catalog'
import type { OptionGroup, Product } from '../../types/product'
import type { PublicShop } from '../../types/request'
import { choose, modelPriceLabel, priceLabel } from '../../utils/linePrice'
import { lineSubtotal } from '../../utils/lines'
import { draftFromChoice, previewLine, toggleOption } from '../../utils/orderLines'
import { formatPrice } from '../../utils/payments'
import type { CartLine } from './cart'

/** Las opciones de un modelo que todavía existen en el producto. */
const modelOptions = (product: Product, model: CatalogModel) => choose(product, model.optionIds).chosen.map((c) => c.option.id)

const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id))

/**
 * Un producto en el link: escoger un modelo del catálogo o "Mi propio diseño", ver qué lleva y,
 * si quiere, cambiar las opciones. Lo que el modelo deja sin escoger, como el tamaño, se pide aquí.
 */
export function ProductView({
  shop,
  product,
  editing,
  onSave,
  onBack,
}: {
  shop: PublicShop
  product: Product
  /** El producto del pedido que se está cambiando, si viene de "Tu pedido". */
  editing?: CartLine
  onSave: (line: CartLine) => void
  onBack: () => void
}) {
  const models = shop.catalog.filter((m) => m.productId === product.id)
  const first = editing ? models.find((m) => m.id === editing.modelId) : models[0]
  const [modelId, setModelId] = useState<string | undefined>(first?.id)
  const [optionIds, setOptionIds] = useState<string[]>(() => editing?.optionIds ?? (first ? modelOptions(product, first) : []))
  const [quantity, setQuantity] = useState(editing?.quantity ?? 1)
  const [missing, setMissing] = useState<string[]>([])
  const model = models.find((m) => m.id === modelId)
  const choice = choose(product, optionIds)
  // Las opciones se ven abiertas sin modelo, si el modelo deja algo obligatorio sin escoger o si ya se cambiaron.
  const [open, setOpen] = useState(() => !first || choice.missing.length > 0 || (editing !== undefined && !sameIds(editing.optionIds, modelOptions(product, first))))
  const changed = model !== undefined && !sameIds(optionIds, modelOptions(product, model))
  const subtotal = lineSubtotal(previewLine(product, quantity, optionIds)) ?? 0

  function pickModel(next: CatalogModel | undefined) {
    const ids = next ? modelOptions(product, next) : []
    setModelId(next?.id)
    setOptionIds(ids)
    setMissing([])
    setOpen(!next || choose(product, ids).missing.length > 0)
  }

  function toggle(group: OptionGroup, optionId: string) {
    setMissing((m) => m.filter((id) => id !== group.id))
    setOptionIds((ids) => toggleOption(ids, group, optionId))
  }

  function save() {
    if (choice.missing.length > 0) {
      setOpen(true)
      setMissing(choice.missing.map((g) => g.id))
      requestAnimationFrame(() => document.getElementById(`grupo-${choice.missing[0].id}`)?.scrollIntoView({ block: 'center' }))
      return
    }
    onSave({ ...draftFromChoice(product, quantity, optionIds, editing), modelId })
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title={product.name} onBack={onBack} />
      <main className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        {product.description && <p className="-mt-2 text-ink-muted">{product.description}</p>}

        {models.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-heading text-section">Elige un modelo</h2>
            <ul className="grid grid-cols-2 gap-3">
              {models.map((m) => (
                <li key={m.id}>
                  <ModelCard selected={m.id === modelId} onClick={() => pickModel(m)} title={m.name} price={modelPriceLabel(product, m.optionIds)}>
                    <StoredPhoto id={m.photoId} alt="" className="aspect-square w-full rounded-md" isPublic />
                  </ModelCard>
                </li>
              ))}
              <li>
                <ModelCard selected={modelId === undefined} onClick={() => pickModel(undefined)} title="Mi propio diseño" price={priceLabel(product)}>
                  <span className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md bg-primary-soft text-primary-ink">
                    <ImageIcon size={28} />
                    <span className="text-caption">Sube tu foto al final</span>
                  </span>
                </ModelCard>
              </li>
            </ul>
          </section>
        )}

        {model && !open && (
          <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
            <h2 className="font-heading text-section">{model.name}</h2>
            {model.description && <p className="whitespace-pre-line">{model.description}</p>}
            <dl className="flex flex-col gap-1">
              {product.groups
                .map((group) => ({ group, names: choice.chosen.filter((c) => c.group.id === group.id).map((c) => c.option.name) }))
                .filter(({ names }) => names.length > 0)
                .map(({ group, names }) => (
                  <div key={group.id} className="flex justify-between gap-3">
                    <dt className="text-ink-muted">{group.name}</dt>
                    <dd className="text-right">{names.join(', ')}</dd>
                  </div>
                ))}
            </dl>
            <button type="button" onClick={() => setOpen(true)} className="h-11 self-start text-label text-primary-ink underline underline-offset-2">
              Cambiar opciones
            </button>
          </section>
        )}

        {open && (
          <section className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h2 className="font-heading text-section">{model ? `Edita el modelo ${model.name}` : 'Elige las opciones'}</h2>
                <p className="text-label font-normal text-ink-muted">{model ? 'Cambia lo que quieras.' : 'Tu idea y tu foto nos las cuentas al final.'}</p>
              </div>
              {changed && model && (
                <button type="button" onClick={() => pickModel(model)} className="h-11 shrink-0 text-label text-primary-ink underline underline-offset-2">
                  Deshacer
                </button>
              )}
            </div>
            <OptionGroupsField product={product} optionIds={optionIds} missing={missing} onToggle={toggle} />
          </section>
        )}

        <Stepper id="p-cantidad" label="Cantidad" value={quantity} onChange={setQuantity} min={1} max={999} />
      </main>
      <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-label">Precio aproximado</span>
          <span className="text-amount">{choice.missing.length > 0 ? 'Por definir' : formatPrice(subtotal)}</span>
        </div>
        <PrimaryButton type="button" onClick={save}>
          {editing ? 'Guardar cambios' : 'Agregar a mi pedido'}
        </PrimaryButton>
      </div>
    </div>
  )
}

function ModelCard({ selected, onClick, title, price, children }: { selected: boolean; onClick: () => void; title: string; price: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex w-full flex-col gap-1 rounded-lg p-2 text-left ${selected ? 'border-2 border-primary bg-primary-soft' : 'border-[1.5px] border-line bg-surface'}`}
    >
      {children}
      <span className="font-bold">{title}</span>
      <span className="text-label font-normal text-ink-muted">{price}</span>
    </button>
  )
}
