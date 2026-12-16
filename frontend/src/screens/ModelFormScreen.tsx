import { useState } from 'react'
import { CameraIcon } from '../components/icons'
import { BlobPhoto, PhotoPicker, StoredPhoto } from '../components/photos'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { BackHeader, ChipButton, Field, FormSection, inputClass, PrimaryButton, Switch, TextInput } from '../components/ui'
import { goBack, navigate } from '../router'
import { useCatalog, useOrders, useProducts, type PhotoDraft } from '../store/context'
import type { CatalogModel } from '../types/catalog'
import type { OptionGroup, Product } from '../types/product'
import { modelPriceLabel } from '../utils/linePrice'
import { formatPrice } from '../utils/payments'

type Draft = {
  name: string
  description: string
  productId: string | undefined
  optionIds: string[]
  visible: boolean
  photo: PhotoDraft | undefined
}

function initialDraft(model: CatalogModel | undefined, productId: string | undefined, photoId: string | undefined): Draft {
  if (model) {
    return { ...model, photo: { kind: 'stored', id: model.photoId, copy: false } }
  }
  return {
    name: '',
    description: '',
    productId,
    optionIds: [],
    visible: true,
    // La foto de un pedido se copia al guardar, para que borrarla del pedido no la quite del catálogo.
    photo: photoId ? { kind: 'stored', id: photoId, copy: true } : undefined,
  }
}

/**
 * Crear o editar un modelo del catálogo de un producto. También se abre desde la foto de un
 * pedido entregado; en ese caso todavía no se sabe de qué producto es y se escoge aquí.
 */
export function ModelFormScreen({ productId, id, fromOrder, photo }: { productId?: string; id?: string; fromOrder?: string; photo?: string }) {
  const catalog = useCatalog()
  const products = useProducts()
  const orders = useOrders()
  const model = id ? catalog.getModel(id) : undefined
  const back = productId ? `/ajustes/productos/${encodeURIComponent(productId)}` : '/ajustes/productos'

  // Lo que falta para abrir el formulario: el modelo, los productos y, si viene de un pedido, el pedido.
  const needs = [...(id && !model ? [catalog] : []), ...(products.status !== 'ready' ? [products] : []), ...(fromOrder && !orders.getOrder(fromOrder) ? [orders] : [])]
  const loading = needs.find((store) => store.status === 'loading')
  const failed = needs.find((store) => store.status === 'error')
  if (loading || failed || (id && !model)) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <BackHeader title="Modelo" fallback={back} />
        <div className="p-4">
          {loading ? (
            <ListSkeleton label="Cargando el modelo…" rows={3} />
          ) : failed ? (
            <LoadError onRetry={failed.retry} title="No pudimos cargar el modelo" message="Puede ser el internet. Tus fotos están guardadas." />
          ) : (
            <StateMessage icon={<CameraIcon size={28} />} title="No encontramos este modelo">
              Puede que alguien lo haya borrado.
            </StateMessage>
          )}
        </div>
      </div>
    )
  }
  return <ModelForm model={model} initial={initialDraft(model, productId, photo)} back={back} />
}

function ModelForm({ model, initial, back }: { model: CatalogModel | undefined; initial: Draft; back: string }) {
  const { save, remove } = useCatalog()
  const { products, getProduct } = useProducts()
  const [draft, setDraft] = useState<Draft>(initial)
  const [errors, setErrors] = useState<{ name?: string; photo?: string; product?: string }>({})
  const [saving, setSaving] = useState(false)
  const product = draft.productId ? getProduct(draft.productId) : undefined

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => ({ ...e, [key === 'productId' ? 'product' : key]: undefined }))
  }

  function toggle(group: OptionGroup, optionId: string) {
    const inGroup = new Set(group.options.map((o) => o.id))
    setDraft((d) => {
      if (d.optionIds.includes(optionId)) return { ...d, optionIds: d.optionIds.filter((id) => id !== optionId) }
      // En un grupo de una sola opción, escoger otra reemplaza la anterior; tocar la escogida la quita.
      const others = group.multiple ? d.optionIds : d.optionIds.filter((id) => !inGroup.has(id))
      return { ...d, optionIds: [...others, optionId] }
    })
  }

  async function submit() {
    if (saving) return
    const found = {
      name: draft.name.trim() ? undefined : 'Escribe el nombre del modelo.',
      photo: draft.photo ? undefined : 'Agrega una foto del modelo.',
      product: product ? undefined : 'Escoge de qué producto es.',
    }
    setErrors(found)
    if (found.name || found.photo || found.product || !draft.photo || !product) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], [data-error]')?.scrollIntoView({ block: 'center' }))
      return
    }
    setSaving(true)
    const saved = await save(model?.id, { name: draft.name, description: draft.description, productId: product.id, optionIds: draft.optionIds, visible: draft.visible }, draft.photo)
    setSaving(false)
    if (!saved) return
    if (model) goBack(back)
    else navigate(`/ajustes/productos/${encodeURIComponent(product.id)}`, { replace: true })
  }

  async function confirmDelete() {
    if (!model || !window.confirm(`¿Quitar "${model.name}" del catálogo y borrar su foto? No se puede deshacer.`)) return
    if (await remove(model.id)) goBack(back)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title={model ? 'Editar modelo' : 'Nuevo modelo'} fallback={back} />
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
          {product && initial.productId && <p className="-mt-1 text-label font-normal text-ink-muted">Catálogo de {product.name}</p>}

          <FormSection title="Foto">
            {draft.photo ? (
              <div className="flex flex-col gap-2">
                {draft.photo.kind === 'new' ? (
                  <BlobPhoto blob={draft.photo.blob} alt="Vista previa del modelo" className="aspect-[4/3] w-full rounded-lg" />
                ) : (
                  <StoredPhoto id={draft.photo.id} alt="Foto del modelo" className="aspect-[4/3] w-full rounded-lg" />
                )}
                <PhotoPicker onPick={(blob) => set('photo', { kind: 'new', blob })} className="flex h-11 items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface text-label">
                  <CameraIcon size={18} /> Cambiar foto
                </PhotoPicker>
              </div>
            ) : (
              <PhotoPicker
                onPick={(blob) => set('photo', { kind: 'new', blob })}
                className={`flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-surface text-label text-ink-muted ${errors.photo ? 'border-unpaid' : 'border-line-strong'}`}
              >
                <CameraIcon size={32} />
                Agregar foto
              </PhotoPicker>
            )}
            {errors.photo && (
              <p data-error className="text-label font-bold text-unpaid">
                {errors.photo}
              </p>
            )}
          </FormSection>

          <FormSection title="Datos">
            <Field label="Nombre" htmlFor="modelo-nombre" error={errors.name}>
              <TextInput id="modelo-nombre" value={draft.name} invalid={!!errors.name} placeholder="Ej. Unicornio" onChange={(e) => set('name', e.target.value)} />
            </Field>
            <Field label="Descripción" htmlFor="modelo-descripcion" hint="La ven tus clientes en el link.">
              <textarea id="modelo-descripcion" rows={3} value={draft.description} onChange={(e) => set('description', e.target.value)} className={`${inputClass} h-auto resize-none py-3`} />
            </Field>
          </FormSection>

          {!initial.productId && (
            <FormSection title="¿De qué producto es?">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Producto">
                {products.map((p) => (
                  <ChipButton
                    key={p.id}
                    selected={p.id === draft.productId}
                    onClick={() => {
                      set('productId', p.id)
                      set('optionIds', [])
                    }}
                  >
                    {p.name}
                  </ChipButton>
                ))}
              </div>
              {errors.product && (
                <p data-error className="text-label font-bold text-unpaid">
                  {errors.product}
                </p>
              )}
            </FormSection>
          )}

          {product && product.groups.length > 0 && <OptionsFields product={product} selected={draft.optionIds} onToggle={toggle} />}

          <FormSection title="Link para clientes">
            <Switch
              label="Mostrar en tu link"
              checked={draft.visible}
              onChange={(visible) => set('visible', visible)}
              description={draft.visible ? 'Tus clientes pueden pedir uno así.' : 'Oculto: solo lo ve tu equipo.'}
            />
          </FormSection>

          {model && (
            <button type="button" onClick={() => void confirmDelete()} className="h-12 text-label text-unpaid">
              Quitar del catálogo
            </button>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          {product && (
            <div className="flex items-baseline justify-between">
              <span className="text-label">Precio con estas opciones</span>
              <span className="text-amount">{modelPriceLabel(product, draft.optionIds)}</span>
            </div>
          )}
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? 'Guardando…' : model ? 'Guardar modelo' : 'Agregar al catálogo'}
          </PrimaryButton>
        </div>
      </form>
    </div>
  )
}

/** Las opciones del producto, por grupo. Un grupo sin escoger lo elige el cliente al pedir. */
function OptionsFields({ product, selected, onToggle }: { product: Product; selected: string[]; onToggle: (group: OptionGroup, optionId: string) => void }) {
  return (
    <FormSection title="Lo que lleva">
      <p className="-mt-2 text-label font-normal text-ink-muted">Lo que dejes sin escoger, como el tamaño, lo elige el cliente al pedir.</p>
      {product.groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-2" role="group" aria-label={group.name}>
          <div className="text-label">{group.name}</div>
          <div className="flex flex-wrap gap-2">
            {group.options.map((option) => (
              <ChipButton key={option.id} selected={selected.includes(option.id)} onClick={() => onToggle(group, option.id)}>
                {option.name}
                {group.setsPrice ? ` · ${formatPrice(option.price)}` : option.price > 0 ? ` · +${formatPrice(option.price)}` : ''}
              </ChipButton>
            ))}
          </div>
        </div>
      ))}
    </FormSection>
  )
}
