import { useMemo, useState } from 'react'
import { GroupEditor } from '../components/GroupEditor'
import { ArrowDownIcon, ArrowUpIcon, CameraIcon, ImageIcon, PlusIcon, StoreIcon, TrashIcon } from '../components/icons'
import { Link } from '../components/Link'
import { BlobPhoto, PhotoPicker, StoredPhoto } from '../components/photos'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { BackHeader, ChipButton, Field, FormSection, inputClass, MoneyInput, PrimaryButton, Switch, TextInput } from '../components/ui'
import { goBack, navigate } from '../router'
import { useCatalog, useProducts, useSession } from '../store/context'
import { useInPane } from '../store/pane'
import type { Product } from '../types/product'
import { groupRule, modelPriceLabel, optionsSummary } from '../utils/linePrice'
import { formatPrice } from '../utils/payments'
import { amount, draftToGroup, draftToInput, emptyGroup, productToDraft, type GroupDraft, type ProductDraft } from '../utils/productForm'

/**
 * Crear o editar un producto. El editor de un grupo de opciones se abre con ?grupo=<clave>
 * en la misma pantalla, así el botón de atrás del celular lo cierra sin perder el borrador.
 * Con `inSetup` se usa dentro de la configuración inicial: sin el catálogo, y al guardar regresa a la lista.
 */
export function ProductFormScreen({ id, group, inSetup = false }: { id?: string; group?: string; inSetup?: boolean }) {
  const { status, retry, getProduct } = useProducts()
  const inPane = useInPane()
  const product = id ? getProduct(id) : undefined

  if (id && !product) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <BackHeader title="Producto" fallback="/ajustes/productos" showBack={!inPane} />
        <div className="p-4">
          {status === 'loading' ? (
            <ListSkeleton label="Cargando el producto…" rows={3} />
          ) : status === 'error' ? (
            <LoadError onRetry={retry} title="No pudimos cargar el producto" message="Puede ser el internet. Tus productos están guardados, no se perdió nada." />
          ) : (
            <StateMessage icon={<StoreIcon size={28} />} title="No encontramos este producto">
              Puede que alguien lo haya borrado.
            </StateMessage>
          )}
        </div>
      </div>
    )
  }
  return <ProductForm product={product} group={group} inSetup={inSetup} />
}

function ProductForm({ product, group, inSetup }: { product: Product | undefined; group: string | undefined; inSetup: boolean }) {
  const inPane = useInPane()
  const { products, save, remove } = useProducts()
  const isOwner = useSession().user?.role === 'owner'
  const initial = useMemo(() => productToDraft(product), [product])
  const [draft, setDraft] = useState<ProductDraft>(initial)
  const [nameError, setNameError] = useState<string>()
  const [saving, setSaving] = useState(false)
  // El grupo nuevo, en blanco, que abre ?grupo=nuevo. Entra al borrador hasta que se guarda.
  const [newGroup, setNewGroup] = useState<GroupDraft>(emptyGroup)

  const set = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  const base = `/ajustes/productos/${product ? encodeURIComponent(product.id) : 'nuevo'}`

  // El editor de grupos: uno que ya está en el borrador, o uno nuevo.
  const editing = group === 'nuevo' ? newGroup : group ? draft.groups.find((g) => g.key === group) : undefined
  if (editing && isOwner) {
    const isNew = !draft.groups.some((g) => g.key === editing.key)
    const priceTakenBy = draft.groups.find((g) => g.setsPrice && g.key !== editing.key)?.name
    return (
      <GroupEditor
        key={editing.key}
        initial={editing}
        isNew={isNew}
        backTo={base}
        priceTakenBy={priceTakenBy}
        onSave={(saved) => {
          setDraft((d) => ({ ...d, groups: isNew ? [...d.groups, saved] : d.groups.map((g) => (g.key === saved.key ? saved : g)) }))
          if (isNew) setNewGroup(emptyGroup())
          goBack(base)
        }}
        onDelete={() => {
          setDraft((d) => ({ ...d, groups: d.groups.filter((g) => g.key !== editing.key) }))
          goBack(base)
        }}
      />
    )
  }

  function openGroup(key = 'nuevo') {
    navigate(`${base}?grupo=${encodeURIComponent(key)}`)
  }

  function moveGroup(index: number, direction: -1 | 1) {
    const groups = [...draft.groups]
    ;[groups[index], groups[index + direction]] = [groups[index + direction], groups[index]]
    set('groups', groups)
  }

  async function submit() {
    if (saving) return
    if (!draft.name.trim()) {
      setNameError('Escribe el nombre del producto.')
      requestAnimationFrame(() => document.getElementById('producto-nombre')?.scrollIntoView({ block: 'center' }))
      return
    }
    setSaving(true)
    const saved = await save(product?.id, draftToInput(draft), draft.photo)
    setSaving(false)
    if (saved && inSetup) {
      goBack('/ajustes/productos')
      return
    }
    // Los grupos y opciones nuevos ya traen su id: el borrador se vuelve a armar con ellos.
    if (saved && product) setDraft(productToDraft(saved))
    // Uno nuevo se abre ya guardado, para poder agregarle fotos a su catálogo.
    if (saved && !product) navigate(`/ajustes/productos/${encodeURIComponent(saved.id)}`, { replace: true })
  }

  async function confirmDelete() {
    if (!product || !window.confirm(`¿Borrar "${product.name}" con su catálogo y sus fotos? Los pedidos que ya lo tienen no cambian. No se puede deshacer.`)) return
    if (await remove(product.id)) goBack('/ajustes/productos')
  }

  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))]
  const setter = draft.groups.find((g) => g.setsPrice)
  const readOnly = !isOwner

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title={!product ? 'Nuevo producto' : readOnly ? product.name : 'Editar producto'} fallback="/ajustes/productos" showBack={!inPane} />
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
          {readOnly && <p className="rounded-md bg-muted px-3 py-2 text-label font-normal text-ink-muted">Solo un admin cambia los productos. Tú puedes agregar fotos a su catálogo.</p>}

          <FormSection title="Foto">
            <div className="flex items-center gap-4">
              {draft.photo?.kind === 'new' ? (
                <BlobPhoto blob={draft.photo.blob} alt="Vista previa del producto" className="size-24 shrink-0 rounded-lg" />
              ) : draft.photo ? (
                <StoredPhoto id={draft.photo.id} alt="Foto del producto" className="size-24 shrink-0 rounded-lg" />
              ) : (
                <span className="inline-flex size-24 shrink-0 items-center justify-center rounded-lg bg-muted text-ink-muted" aria-hidden="true">
                  <ImageIcon size={32} />
                </span>
              )}
              {!readOnly && (
                <div className="flex flex-col gap-1">
                  <PhotoPicker onPick={(blob) => set('photo', { kind: 'new', blob })} className="inline-flex h-11 items-center gap-2 text-label text-primary-ink">
                    <CameraIcon size={18} /> {draft.photo ? 'Cambiar foto' : 'Agregar foto'}
                  </PhotoPicker>
                  {draft.photo && (
                    <button type="button" onClick={() => set('photo', null)} className="inline-flex h-11 items-center gap-2 text-label text-unpaid">
                      <TrashIcon size={18} /> Quitar foto
                    </button>
                  )}
                </div>
              )}
            </div>
          </FormSection>

          <FormSection title="Datos">
            <Field label="Nombre" htmlFor="producto-nombre" error={nameError}>
              <TextInput
                id="producto-nombre"
                value={draft.name}
                invalid={!!nameError}
                disabled={readOnly}
                placeholder="Ej. Galletas decoradas"
                onChange={(e) => {
                  set('name', e.target.value)
                  setNameError(undefined)
                }}
              />
            </Field>
            <Field label="Categoría" htmlFor="producto-categoria" hint="Para ordenar tu lista, como Pasteles o Postres.">
              {!readOnly && categories.length > 0 && (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Categorías que ya usas">
                  {categories.map((category) => (
                    <ChipButton key={category} selected={draft.category === category} onClick={() => set('category', draft.category === category ? '' : category)}>
                      {category}
                    </ChipButton>
                  ))}
                </div>
              )}
              <TextInput id="producto-categoria" value={draft.category} disabled={readOnly} placeholder="Escribe una categoría" onChange={(e) => set('category', e.target.value)} />
            </Field>
            <Field label="Descripción" htmlFor="producto-descripcion" hint="La ven tus clientes en el link.">
              <textarea
                id="producto-descripcion"
                rows={3}
                value={draft.description}
                disabled={readOnly}
                onChange={(e) => set('description', e.target.value)}
                className={`${inputClass} h-auto resize-none py-3`}
              />
            </Field>
          </FormSection>

          <FormSection title="Precio">
            {setter ? (
              <p className="text-label font-normal">
                Lo define el grupo <strong>{setter.name}</strong>: {priceRange(draftToGroup(setter).options.map((o) => o.price))}. Las demás opciones se suman.
              </p>
            ) : (
              <Field label="Precio por pieza" htmlFor="producto-precio" hint="Las opciones con precio se suman. Si cambia con el tamaño, agrega un grupo que defina el precio.">
                {readOnly ? (
                  <div className="text-amount">{formatPrice(amount(draft.basePrice))}</div>
                ) : (
                  <MoneyInput id="producto-precio" value={draft.basePrice} onChange={(value) => set('basePrice', value)} />
                )}
              </Field>
            )}
          </FormSection>

          <FormSection title="Opciones">
            {draft.groups.length === 0 ? (
              <p className="text-label font-normal text-ink-muted">Sin opciones: se vende siempre igual. Agrega grupos como Tamaño, Sabor o Extras.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {draft.groups.map((g, index) => (
                  <li key={g.key} className="flex items-start gap-1 rounded-lg border border-line bg-surface py-3 pr-1 pl-4">
                    <div className="min-w-0 grow">
                      <div className="font-bold">{g.name}</div>
                      <div className="text-caption text-ink-muted">{groupRule(g)}</div>
                      <div className="mt-1 text-label font-normal">{optionsSummary(draftToGroup(g))}</div>
                    </div>
                    {!readOnly && (
                      <div className="flex shrink-0 flex-col items-end">
                        <button type="button" onClick={() => openGroup(g.key)} className="h-10 px-3 text-label text-primary-ink">
                          Editar
                        </button>
                        <div className="flex">
                          <button type="button" aria-label={`Subir ${g.name}`} disabled={index === 0} onClick={() => moveGroup(index, -1)} className="inline-flex size-10 items-center justify-center text-ink-muted disabled:opacity-30">
                            <ArrowUpIcon size={18} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Bajar ${g.name}`}
                            disabled={index === draft.groups.length - 1}
                            onClick={() => moveGroup(index, 1)}
                            className="inline-flex size-10 items-center justify-center text-ink-muted disabled:opacity-30"
                          >
                            <ArrowDownIcon size={18} />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!readOnly && (
              <button type="button" onClick={() => openGroup()} className="flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-line-strong bg-surface text-label">
                <PlusIcon size={18} /> Agregar grupo de opciones
              </button>
            )}
          </FormSection>

          {product && !inSetup && <CatalogSection product={product} locked={dirty} />}

          <FormSection title="Link para clientes">
            <Switch
              label="Mostrar en tu link"
              checked={draft.visible}
              disabled={readOnly}
              onChange={(visible) => set('visible', visible)}
              description={draft.visible ? 'Tus clientes ven el producto y su catálogo.' : 'Oculto: no sale en tu link, pero sí al tomar pedidos.'}
            />
          </FormSection>

          {product && isOwner && (
            <button type="button" onClick={() => void confirmDelete()} className="h-12 text-label text-unpaid">
              Eliminar producto
            </button>
          )}
        </div>

        {!readOnly && (
          <div className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
            <PrimaryButton type="submit" disabled={saving || (!!product && !dirty)}>
              {saving ? 'Guardando…' : product ? 'Guardar cambios' : 'Agregar producto'}
            </PrimaryButton>
          </div>
        )}
      </form>
    </div>
  )
}

/** "de $450 a $2,250", o el precio solo si todas cuestan lo mismo. */
function priceRange(prices: number[]): string {
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return min === max ? formatPrice(min) : `de ${formatPrice(min)} a ${formatPrice(max)}`
}

/** Los modelos del catálogo de este producto. Con cambios sin guardar no se puede salir a editarlos. */
function CatalogSection({ product, locked }: { product: Product; locked: boolean }) {
  const { status, retry, models } = useCatalog()
  const own = models.filter((m) => m.productId === product.id)
  const base = `/ajustes/productos/${encodeURIComponent(product.id)}/modelos`

  return (
    <FormSection title={`Catálogo${own.length > 0 ? ` · ${own.length}` : ''}`}>
      <p className="text-label font-normal text-ink-muted">
        {locked ? 'Guarda los cambios del producto antes de editar su catálogo.' : 'Fotos de trabajos que ya hiciste. Tus clientes las ven en el link y piden uno así.'}
      </p>
      {status === 'loading' ? (
        <ListSkeleton label="Cargando el catálogo…" rows={1} />
      ) : status === 'error' ? (
        <LoadError onRetry={retry} title="No pudimos cargar el catálogo" message="Puede ser el internet. Tus fotos están guardadas." />
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {own.map((model) => (
            <li key={model.id}>
              <Link
                to={`${base}/${encodeURIComponent(model.id)}`}
                aria-disabled={locked || undefined}
                onClick={(e) => locked && e.preventDefault()}
                className={`flex flex-col gap-1 text-ink no-underline ${locked ? 'opacity-50' : ''}`}
              >
                <StoredPhoto id={model.photoId} alt="" className="aspect-square w-full rounded-md" />
                <span className="truncate text-label">{model.name}</span>
                <span className="text-caption text-ink-muted">
                  {modelPriceLabel(product, model.optionIds)}
                  {!model.visible && ' · oculto'}
                </span>
              </Link>
            </li>
          ))}
          <li>
            <Link
              to={`${base}/nuevo`}
              aria-disabled={locked || undefined}
              onClick={(e) => locked && e.preventDefault()}
              className={`flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-line-strong bg-surface text-center text-caption text-ink-muted no-underline ${locked ? 'opacity-50' : ''}`}
            >
              <PlusIcon size={22} />
              Agregar al catálogo
            </Link>
          </li>
        </ul>
      )}
    </FormSection>
  )
}
