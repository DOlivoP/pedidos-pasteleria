import { useMemo, useState } from 'react'
import { CameraIcon } from '../components/icons'
import { DecorationField, ExtrasPicker, FormSection, ProductsFields } from '../components/OrderFields'
import { BlobPhoto, PhotoPicker, StoredPhoto } from '../components/photos'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { BackHeader, Field, inputClass, PrimaryButton, TextInput } from '../components/ui'
import { goBack, navigate } from '../router'
import { useCatalog, useOrders, usePrices, type PhotoDraft } from '../store/context'
import type { CatalogModel } from '../types/catalog'
import type { Order } from '../types/order'
import type { DecorationLevel } from '../types/prices'
import { formatPrice } from '../utils/payments'
import { emptyProduct, fromDraft, toDraft, type ProductDraft } from '../utils/productDraft'
import { quoteOrder } from '../utils/quote'

type Draft = {
  name: string
  description: string
  products: ProductDraft[]
  decoration: DecorationLevel
  extras: string[]
  visible: boolean
  photo: PhotoDraft | undefined
}

function initialDraft(model: CatalogModel | undefined, order: Order | undefined, photoId: string | undefined): Draft {
  if (model) {
    return {
      name: model.name,
      description: model.description,
      products: model.items.map(toDraft),
      decoration: model.decoration,
      extras: [...model.extras],
      visible: model.visible,
      photo: { kind: 'stored', id: model.photoId, copy: false },
    }
  }
  return {
    name: '',
    description: '',
    products: order ? order.items.map(toDraft) : [emptyProduct()],
    decoration: order?.decoration ?? 'simple',
    extras: order ? [...order.extras] : [],
    visible: true,
    // La foto de un pedido se copia al guardar, para que borrarla del pedido no la quite del catálogo.
    photo: photoId ? { kind: 'stored', id: photoId, copy: true } : undefined,
  }
}

/** Crear o editar un modelo del catálogo. También se abre desde la foto de un pedido entregado. */
export function ModelFormScreen({ id, fromOrder, photo }: { id?: string; fromOrder?: string; photo?: string }) {
  const { status, retry, getModel } = useCatalog()
  const { getOrder, status: ordersStatus, retry: retryOrders } = useOrders()
  const model = id ? getModel(id) : undefined
  const order = fromOrder ? getOrder(fromOrder) : undefined

  const waiting = (id && !model && status === 'loading') || (fromOrder && !order && ordersStatus === 'loading')
  // Si no cargó el catálogo (o el pedido de donde viene la foto), no sabemos si el modelo existe: se ofrece reintentar.
  const failed = (id && !model && status === 'error') || (fromOrder && !order && ordersStatus === 'error')
  if (waiting || failed || (id && !model)) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <BackHeader title="Modelo" fallback="/ajustes/catalogo" />
        <div className="p-4">
          {waiting ? (
            <ListSkeleton label="Cargando el modelo…" />
          ) : failed ? (
            <LoadError onRetry={status === 'error' ? retry : retryOrders} />
          ) : (
            <StateMessage icon={<CameraIcon size={28} />} title="No encontramos este modelo">
              Puede que alguien lo haya borrado.
            </StateMessage>
          )}
        </div>
      </div>
    )
  }
  return <ModelForm model={model} initial={initialDraft(model, order, photo)} />
}

function ModelForm({ model, initial }: { model: CatalogModel | undefined; initial: Draft }) {
  const { save, remove } = useCatalog()
  const { priceList } = usePrices()
  const [draft, setDraft] = useState<Draft>(initial)
  const [errors, setErrors] = useState<{ name?: string; photo?: string }>({})
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (key === 'name' || key === 'photo') setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const items = useMemo(() => draft.products.map(fromDraft), [draft.products])
  const price = priceList ? quoteOrder({ items, decoration: draft.decoration, extras: draft.extras, delivery: { method: 'pickup' } }, priceList).total : undefined

  async function submit() {
    if (saving) return
    const found = { name: draft.name.trim() ? undefined : 'Escribe el nombre del modelo.', photo: draft.photo ? undefined : 'Agrega una foto del modelo.' }
    setErrors(found)
    if (found.name || !draft.photo) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], #modelo-foto-error')?.scrollIntoView({ block: 'center' }))
      return
    }
    setSaving(true)
    const saved = await save(model?.id, { name: draft.name, description: draft.description, items, decoration: draft.decoration, extras: draft.extras, visible: draft.visible }, draft.photo)
    setSaving(false)
    if (saved) {
      if (model) goBack('/ajustes/catalogo')
      else navigate('/ajustes/catalogo', { replace: true })
    }
  }

  async function confirmDelete() {
    if (!model || !window.confirm(`¿Borrar el modelo "${model.name}" y su foto? No se puede deshacer.`)) return
    if (await remove(model.id)) goBack('/ajustes/catalogo')
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title={model ? 'Editar modelo' : 'Nuevo modelo'} fallback="/ajustes/catalogo" />
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
          <FormSection title="Foto">
            {draft.photo ? (
              <div className="flex flex-col gap-2">
                {draft.photo.kind === 'new' ? (
                  <BlobPhoto blob={draft.photo.blob} alt="Vista previa del modelo" className="aspect-[4/3] w-full rounded-lg" />
                ) : (
                  <StoredPhoto id={draft.photo.id} alt="Foto del modelo" className="aspect-[4/3] w-full rounded-lg" />
                )}
                <PhotoPicker
                  onPick={(blob) => set('photo', { kind: 'new', blob })}
                  className="flex h-11 items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface text-label"
                >
                  <CameraIcon size={18} /> Cambiar foto
                </PhotoPicker>
                {draft.photo.kind === 'new' && <p className="text-caption text-ink-muted">Vista previa. La foto se guarda cuando guardes el modelo.</p>}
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
              <p id="modelo-foto-error" className="text-label font-bold text-unpaid">
                {errors.photo}
              </p>
            )}
          </FormSection>

          <FormSection title="Datos">
            <Field label="Nombre" htmlFor="modelo-nombre" error={errors.name}>
              <TextInput id="modelo-nombre" value={draft.name} invalid={!!errors.name} placeholder="Ej. Pastel de flores" onChange={(e) => set('name', e.target.value)} />
            </Field>
            <Field label="Descripción" htmlFor="modelo-descripcion" hint="La ven tus clientes en el link.">
              <textarea id="modelo-descripcion" rows={3} value={draft.description} onChange={(e) => set('description', e.target.value)} className={`${inputClass} h-auto resize-none py-3`} />
            </Field>
            <button
              type="button"
              role="switch"
              aria-checked={draft.visible}
              onClick={() => set('visible', !draft.visible)}
              className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-line bg-surface px-4 text-left"
            >
              <span>
                <span className="block font-bold">Mostrar en el link</span>
                <span className="block text-caption text-ink-muted">{draft.visible ? 'Tus clientes lo ven.' : 'Oculto: solo lo ves tú.'}</span>
              </span>
              <span aria-hidden="true" className={`flex h-7 w-12 shrink-0 items-center rounded-pill p-0.5 ${draft.visible ? 'justify-end bg-primary' : 'justify-start bg-line-strong'}`}>
                <span className="size-6 rounded-pill bg-white" />
              </span>
            </button>
          </FormSection>

          <FormSection title="Qué lleva">
            <ProductsFields products={draft.products} priceList={priceList} onChange={(products) => set('products', products)} />
            <DecorationField value={draft.decoration} priceList={priceList} onChange={(v) => set('decoration', v)} />
            <ExtrasPicker priceList={priceList} selected={draft.extras} onChange={(extras) => set('extras', extras)} />
          </FormSection>

          {model && (
            <button type="button" onClick={() => void confirmDelete()} className="h-12 text-label text-unpaid">
              Borrar modelo
            </button>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          {price !== undefined && (
            <div className="flex items-baseline justify-between">
              <span className="text-label">Precio con tu lista</span>
              <span className="text-amount">{formatPrice(price)}</span>
            </div>
          )}
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? 'Guardando…' : model ? 'Guardar cambios' : 'Agregar al catálogo'}
          </PrimaryButton>
        </div>
      </form>
    </div>
  )
}
