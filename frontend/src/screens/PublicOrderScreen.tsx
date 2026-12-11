import { useEffect, useMemo, useState } from 'react'
import { AlertIcon, BackIcon, CameraIcon, CheckIcon, TrashIcon } from '../components/icons'
import { LogoBadge } from '../components/Logo'
import { applyBrand } from '../config/applyBrand'
import { BlobPhoto, PhotoPicker, StoredPhoto } from '../components/photos'
import { DecorationField, ExtrasPicker, FormSection, ProductsFields } from '../components/OrderFields'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { Choice, Field, inputClass, PrimaryButton, SecondaryButton, TextInput } from '../components/ui'
import { errorMessage, ServiceError } from '../services/errors'
import * as requestsService from '../services/requestsService'
import type { DecorationLevel } from '../types/prices'
import type { CatalogModel } from '../types/catalog'
import type { OrderRequestInput, PublicShop } from '../types/request'
import { DECORATION_LABELS } from '../utils/quote'
import { describeItem, flavorLabel, tierLabel } from '../utils/orders'
import * as photosService from '../services/photosService'
import { addDays, combineDateTime, dateKey, formatLongDate, startOfDay } from '../utils/dates'
import { emptyProduct, fromDraft, toDraft, type ProductDraft } from '../utils/productDraft'
import { formatPrice } from '../utils/payments'
import { formatPhone, phoneDigits } from '../utils/phone'
import { quoteOrder } from '../utils/quote'
import { useBrand } from '../store/context'

/*
  El formulario que abre el cliente desde el link de la pastelería (#/p/<slug>).
  No pide sesión. Lo que manda es una solicitud: la pastelería la revisa y la
  confirma por WhatsApp antes de que sea un pedido.
  Habla de "tú" con el cliente; el resto de la app le habla al equipo.
*/

type Draft = {
  name: string
  phone: string
  products: ProductDraft[]
  decoration: DecorationLevel
  extras: string[]
  design: string
  day: string
  time: string
  method: 'delivery' | 'pickup'
  address: string
  /** La foto de referencia del cliente, todavía sin subir. */
  photo: Blob | undefined
}

type Errors = Partial<Record<'name' | 'phone' | 'day' | 'time' | 'address', string>>

type Load = { status: 'loading' } | { status: 'ready'; shop: PublicShop } | { status: 'not-found' } | { status: 'error' }

export function PublicOrderScreen({ slug }: { slug: string }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    requestsService.getPublicShop(slug).then(
      (shop) => !cancelled && setLoad({ status: 'ready', shop }),
      (error) => {
        if (cancelled) return
        setLoad({ status: error instanceof ServiceError && error.code === 'not-found' ? 'not-found' : 'error' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [slug, attempt])

  if (load.status === 'ready') return <PublicShopView shop={load.shop} />

  return (
    <div className="flex h-full flex-col gap-4 p-4 pt-8">
      {load.status === 'loading' && <ListSkeleton label="Cargando…" />}
      {load.status === 'error' && (
        <LoadError
          onRetry={() => {
            setLoad({ status: 'loading' })
            setAttempt((n) => n + 1)
          }}
        />
      )}
      {load.status === 'not-found' && (
        <StateMessage icon={<AlertIcon size={28} />} title="No encontramos esta pastelería">
          Revisa que el link esté completo o pídele uno nuevo a la pastelería.
        </StateMessage>
      )}
    </div>
  )
}

/**
 * El link se pinta con el color de su pastelería. Al salir regresa el de la app, por si alguien
 * del equipo abrió el link desde su propio celular.
 */
function usePublicBrand(shop: PublicShop) {
  const app = useBrand().brand
  useEffect(() => {
    applyBrand(shop)
    document.title = shop.name
    return () => {
      applyBrand(app)
      document.title = `${app.name} · Pedidos`
    }
  }, [shop, app])
}

function emptyDraft(model?: CatalogModel): Draft {
  return {
    name: '', phone: '',
    products: model ? model.items.map(toDraft) : [emptyProduct()],
    decoration: model?.decoration ?? 'simple',
    extras: model ? [...model.extras] : [],
    design: '', day: '', time: '', method: 'pickup', address: '', photo: undefined,
  }
}

type View = { name: 'catalog' } | { name: 'model'; model: CatalogModel } | { name: 'form'; model?: CatalogModel }

/** Con catálogo, el link abre en los modelos; sin catálogo, directo en el formulario. */
function PublicShopView({ shop }: { shop: PublicShop }) {
  usePublicBrand(shop)
  const start: View = shop.catalog.length > 0 ? { name: 'catalog' } : { name: 'form' }
  const [view, setView] = useState<View>(start)

  if (view.name === 'catalog') return <PublicCatalog shop={shop} onOpen={(model) => setView({ name: 'model', model })} onCustom={() => setView({ name: 'form' })} />
  if (view.name === 'model') return <ModelSheet shop={shop} model={view.model} onBack={() => setView({ name: 'catalog' })} onPick={() => setView({ name: 'form', model: view.model })} />
  return (
    <PublicForm
      key={view.model?.id ?? 'libre'}
      shop={shop}
      model={view.model}
      onBackToCatalog={shop.catalog.length > 0 ? () => setView({ name: 'catalog' }) : undefined}
      onRestart={() => setView(start)}
    />
  )
}

function ShopHeader({ shop, title }: { shop: PublicShop; title: string }) {
  return (
    <header className="flex shrink-0 items-center gap-3 px-4 pt-5 pb-2">
      <LogoBadge brand={shop} />
      <div className="min-w-0">
        <h1 className="font-heading text-title">{title}</h1>
        <div className="text-label font-normal text-ink-muted">{shop.name}</div>
      </div>
    </header>
  )
}

const pickupPrice = (model: CatalogModel, shop: PublicShop) => quoteOrder({ ...model, delivery: { method: 'pickup' } }, shop.priceList).total

function PublicCatalog({ shop, onOpen, onCustom }: { shop: PublicShop; onOpen: (model: CatalogModel) => void; onCustom: () => void }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ShopHeader shop={shop} title="Escoge tu pastel" />
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-6">
        <p className="mb-3 text-label font-normal text-ink-muted">Toca un modelo para ver qué lleva. Después puedes cambiar sabores, tamaño o decoración.</p>
        <ul className="grid grid-cols-2 gap-3">
          {shop.catalog.map((model) => (
            <li key={model.id}>
              <button type="button" onClick={() => onOpen(model)} className="flex w-full flex-col overflow-hidden rounded-lg border border-line bg-surface text-left">
                <StoredPhoto id={model.photoId} alt="" className="aspect-square w-full" isPublic />
                <span className="flex flex-col px-3 py-2">
                  <span className="font-bold">{model.name}</span>
                  <span className="text-label font-normal text-ink-muted">desde {formatPrice(pickupPrice(model, shop))}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </main>
      <div className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <SecondaryButton type="button" onClick={onCustom} className="w-full">
          Armar mi pedido desde cero
        </SecondaryButton>
      </div>
    </div>
  )
}

function ModelSheet({ shop, model, onBack, onPick }: { shop: PublicShop; model: CatalogModel; onBack: () => void; onPick: () => void }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-1 pt-4 pr-4 pb-2 pl-1">
        <button type="button" aria-label="Ver otros modelos" onClick={onBack} className="inline-flex size-12 shrink-0 items-center justify-center text-ink">
          <BackIcon size={24} />
        </button>
        <h1 className="min-w-0 truncate font-heading text-title">{model.name}</h1>
      </header>
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        <StoredPhoto id={model.photoId} alt={model.name} className="aspect-square w-full rounded-lg" isPublic />
        {model.description && <p className="whitespace-pre-line">{model.description}</p>}
        <div className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
          <div className="text-label">Qué lleva</div>
          {model.items.map((item, i) => (
            <div key={i}>
              <div>{describeItem(item)}</div>
              {item.kind === 'cake' &&
                item.tiers.map((tier, t) =>
                  tier.flavor ? (
                    <div key={t} className="text-label font-normal text-ink-muted">
                      {tierLabel(t, item.tiers.length)}: {flavorLabel(tier.flavor, tier.filling)}
                    </div>
                  ) : null,
                )}
            </div>
          ))}
          <div>Decoración {DECORATION_LABELS[model.decoration].toLocaleLowerCase('es-MX')}</div>
          {model.extras.length > 0 && <div>Con {model.extras.join(', ').toLocaleLowerCase('es-MX')}</div>}
        </div>
      </main>
      <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <div className="flex items-baseline justify-between">
          <span className="text-label">Precio aproximado</span>
          <span className="text-amount">{formatPrice(pickupPrice(model, shop))}</span>
        </div>
        <PrimaryButton type="button" onClick={onPick}>
          Quiero uno así
        </PrimaryButton>
      </div>
    </div>
  )
}

function PublicForm({
  shop,
  model,
  onBackToCatalog,
  onRestart,
}: {
  shop: PublicShop
  model: CatalogModel | undefined
  onBackToCatalog: (() => void) | undefined
  onRestart: () => void
}) {
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(model))
  const [errors, setErrors] = useState<Errors>({})
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [sent, setSent] = useState<{ name: string; phone: string; deliveryAt: Date } | undefined>()

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }))
    setSendError('')
  }

  const items = useMemo(() => draft.products.map(fromDraft), [draft.products])
  const delivery = draft.method === 'delivery' ? { method: 'delivery' as const, address: draft.address.trim() } : { method: 'pickup' as const }
  const estimate = quoteOrder({ items, decoration: draft.decoration, extras: draft.extras, delivery }, shop.priceList).total
  const tomorrow = dateKey(addDays(startOfDay(new Date()), 1))

  async function submit() {
    if (sending) return
    const found: Errors = {}
    if (!draft.name.trim()) found.name = 'Escribe tu nombre.'
    if (phoneDigits(draft.phone).length !== 10) found.phone = 'Escribe tu WhatsApp a 10 dígitos.'
    if (!draft.day) found.day = 'Escoge el día.'
    else if (draft.day < tomorrow) found.day = 'Tiene que ser a partir de mañana.'
    if (!draft.time) found.time = 'Escoge la hora.'
    if (draft.method === 'delivery' && !draft.address.trim()) found.address = 'Escribe a dónde lo llevamos.'
    const deliveryAt = combineDateTime(draft.day, draft.time)
    setErrors(found)
    if (Object.keys(found).length > 0 || !deliveryAt) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    const input: OrderRequestInput = {
      customer: { name: draft.name, phone: draft.phone },
      items,
      decoration: draft.decoration,
      extras: draft.extras,
      design: draft.design,
      deliveryAt,
      delivery,
      modelId: model?.id,
    }
    setSending(true)
    try {
      // La foto va primero porque la solicitud guarda su id. Si la solicitud falla, la foto queda
      // sin usar y el servidor la borra en la limpieza de la noche.
      if (draft.photo) input.referencePhotoId = await photosService.uploadPublicPhoto(shop.slug, draft.photo)
      await requestsService.submitRequest(shop.slug, input)
      setSent({ name: draft.name.trim(), phone: draft.phone.trim(), deliveryAt })
    } catch (error) {
      setSendError(errorMessage(error, 'No pudimos mandar tu pedido. Revisa tu internet e intenta otra vez.'))
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <span className="flex size-16 items-center justify-center rounded-pill bg-paid-soft text-paid" aria-hidden="true">
          <CheckIcon size={32} strokeWidth={2.5} />
        </span>
        <h1 className="font-heading text-title">Recibimos tu pedido</h1>
        <p className="text-ink-muted">
          {shop.name} te va a escribir por WhatsApp al {formatPhone(sent.phone)} para confirmar el precio y el anticipo. Tu fecha queda apartada
          cuando te confirmen.
        </p>
        <p className="text-label">Para el {formatLongDate(sent.deliveryAt)}</p>
        <SecondaryButton
          type="button"
          onClick={onRestart}
        >
          Hacer otro pedido
        </SecondaryButton>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ShopHeader shop={shop} title="Haz tu pedido" />

      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
          {model && (
            <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-2">
              <StoredPhoto id={model.photoId} alt="" className="size-16 shrink-0 rounded-md" isPublic />
              <div className="min-w-0 grow">
                <div className="text-caption text-ink-muted">Basado en el modelo</div>
                <div className="truncate font-bold">{model.name}</div>
              </div>
              {onBackToCatalog && (
                <button type="button" onClick={onBackToCatalog} className="h-11 shrink-0 px-2 text-label text-primary-ink underline underline-offset-2">
                  Cambiar
                </button>
              )}
            </div>
          )}
          {!model && onBackToCatalog && (
            <button type="button" onClick={onBackToCatalog} className="self-start text-label text-primary-ink underline underline-offset-2">
              Ver el catálogo
            </button>
          )}

          <FormSection title="Tus datos">
            <Field label="Nombre" htmlFor="p-nombre" error={errors.name}>
              <TextInput id="p-nombre" autoComplete="name" value={draft.name} invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
            </Field>
            <Field label="WhatsApp" htmlFor="p-telefono" hint="Ahí te confirmamos el pedido." error={errors.phone}>
              <TextInput id="p-telefono" type="tel" inputMode="tel" autoComplete="tel-national" value={draft.phone} invalid={!!errors.phone} onChange={(e) => set('phone', e.target.value)} />
            </Field>
          </FormSection>

          <FormSection title="Qué quieres">
            <ProductsFields products={draft.products} priceList={shop.priceList} onChange={(products) => set('products', products)} />
          </FormSection>

          <FormSection title="Decoración">
            <DecorationField value={draft.decoration} priceList={shop.priceList} onChange={(v) => set('decoration', v)} />
            <ExtrasPicker priceList={shop.priceList} selected={draft.extras} onChange={(extras) => set('extras', extras)} />
            <ReferencePhoto photo={draft.photo} onChange={(photo) => set('photo', photo)} />
            <Field label="Cuéntanos el diseño" htmlFor="p-diseno" hint="Colores, temática, qué dice el letrero…">
              <textarea id="p-diseno" rows={3} value={draft.design} onChange={(e) => set('design', e.target.value)} className={`${inputClass} h-auto resize-none py-3`} />
            </Field>
          </FormSection>

          <FormSection title="Entrega">
            <div className="flex gap-3">
              <Field label="Fecha" htmlFor="p-fecha" error={errors.day}>
                <TextInput id="p-fecha" type="date" min={tomorrow} value={draft.day} invalid={!!errors.day} onChange={(e) => set('day', e.target.value)} />
              </Field>
              <Field label="Hora" htmlFor="p-hora" error={errors.time}>
                <TextInput id="p-hora" type="time" step={900} value={draft.time} invalid={!!errors.time} onChange={(e) => set('time', e.target.value)} />
              </Field>
            </div>
            <Choice
              label="Cómo lo recibes"
              value={draft.method}
              onChange={(v) => set('method', v)}
              options={[
                { value: 'pickup', label: 'Paso por él' },
                { value: 'delivery', label: 'A domicilio' },
              ]}
            />
            {draft.method === 'delivery' && (
              <Field label="Dirección" htmlFor="p-direccion" error={errors.address}>
                <TextInput id="p-direccion" autoComplete="street-address" value={draft.address} invalid={!!errors.address} onChange={(e) => set('address', e.target.value)} />
              </Field>
            )}
          </FormSection>
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-label">Precio aproximado</span>
            <span className="text-amount">{formatPrice(estimate)}</span>
          </div>
          <p className="-mt-1 text-caption text-ink-muted">La pastelería te confirma el precio final.</p>
          <div aria-live="polite">{sendError && <p className="text-label font-bold text-unpaid">{sendError}</p>}</div>
          <PrimaryButton type="submit" disabled={sending}>
            {sending ? 'Enviando…' : 'Enviar pedido'}
          </PrimaryButton>
        </div>
      </form>
    </div>
  )
}

/** La foto de referencia del cliente ("quiero uno como este"), con vista previa antes de mandarla. */
function ReferencePhoto({ photo, onChange }: { photo: Blob | undefined; onChange: (photo: Blob | undefined) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-label">Foto de referencia (opcional)</div>
      {photo ? (
        <div className="flex items-center gap-3">
          <BlobPhoto blob={photo} alt="Tu foto de referencia" className="size-24 shrink-0 rounded-md" />
          <button type="button" onClick={() => onChange(undefined)} className="inline-flex h-11 items-center gap-1 px-2 text-label text-unpaid">
            <TrashIcon size={18} /> Quitar
          </button>
        </div>
      ) : (
        <PhotoPicker onPick={onChange} className="flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-line-strong bg-surface text-label">
          <CameraIcon size={20} /> Agregar una foto
        </PhotoPicker>
      )}
      <p className="text-caption text-ink-muted">Si viste un pastel que te gustó, súbelo aquí.</p>
    </div>
  )
}
