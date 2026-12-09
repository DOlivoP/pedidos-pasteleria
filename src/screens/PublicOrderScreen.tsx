import { useEffect, useMemo, useState } from 'react'
import { AlertIcon, CheckIcon } from '../components/icons'
import { LogoBadge } from '../components/Logo'
import { DecorationField, ExtrasPicker, FormSection, ProductsFields } from '../components/OrderFields'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { Choice, Field, inputClass, PrimaryButton, SecondaryButton, TextInput } from '../components/ui'
import { errorMessage, ServiceError } from '../services/errors'
import * as requestsService from '../services/requestsService'
import type { DecorationLevel } from '../types/prices'
import type { OrderRequestInput, PublicShop } from '../types/request'
import { addDays, combineDateTime, dateKey, formatLongDate, startOfDay } from '../utils/dates'
import { emptyProduct, fromDraft, type ProductDraft } from '../utils/productDraft'
import { formatPrice } from '../utils/payments'
import { formatPhone, phoneDigits } from '../utils/phone'
import { quoteOrder } from '../utils/quote'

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

  if (load.status === 'ready') return <PublicForm shop={load.shop} />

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

function emptyDraft(): Draft {
  return {
    name: '', phone: '', products: [emptyProduct()], decoration: 'simple', extras: [], design: '',
    day: '', time: '', method: 'pickup', address: '',
  }
}

function PublicForm({ shop }: { shop: PublicShop }) {
  const [draft, setDraft] = useState<Draft>(emptyDraft)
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
    }
    setSending(true)
    try {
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
          onClick={() => {
            setDraft(emptyDraft())
            setSent(undefined)
          }}
        >
          Hacer otro pedido
        </SecondaryButton>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 px-4 pt-5 pb-2">
        <LogoBadge />
        <div className="min-w-0">
          <h1 className="font-heading text-title">Haz tu pedido</h1>
          <div className="text-label font-normal text-ink-muted">{shop.name}</div>
        </div>
      </header>

      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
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
