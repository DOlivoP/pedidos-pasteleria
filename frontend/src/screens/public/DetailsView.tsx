import { useState } from 'react'
import { LineList } from '../../components/LinePicker'
import { PhotoField } from '../../components/photos'
import { BackHeader, Choice, Field, FormSection, inputClass, PrimaryButton, TextInput } from '../../components/ui'
import type { PublicShop } from '../../types/request'
import { addDays, dateKey, startOfDay } from '../../utils/dates'
import { lineSubtotal } from '../../utils/lines'
import { formatPrice } from '../../utils/payments'
import { detailErrors, estimate, lineProblem, MAX_LINES, type CartLine, type DetailErrors, type Details } from './cart'

/**
 * El último paso del link: lo que escogió, la fecha, cómo lo recibe y sus datos, con el total
 * estimado abajo. Desde aquí puede regresar a la tienda por otro producto sin perder nada.
 */
export function DetailsView({
  shop,
  cart,
  details,
  onChange,
  onEditLine,
  onRemoveLine,
  onAddMore,
  onBack,
  onSend,
  sending,
  sendError,
}: {
  shop: PublicShop
  cart: CartLine[]
  details: Details
  onChange: (details: Details) => void
  onEditLine: (line: CartLine) => void
  onRemoveLine: (key: string) => void
  onAddMore: () => void
  onBack: () => void
  onSend: () => void
  sending: boolean
  sendError: string
}) {
  const [errors, setErrors] = useState<DetailErrors>({})
  const tomorrow = dateKey(addDays(startOfDay(new Date()), 1))
  const incomplete = cart.length === 0 || cart.some((l) => lineProblem(shop, l))
  const products = cart.reduce((sum, l) => sum + (lineSubtotal(l.line) ?? 0), 0)

  const set = <K extends keyof Details>(key: K, value: Details[K]) => {
    onChange({ ...details, [key]: value })
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function submit() {
    const found = detailErrors(shop, cart, details, new Date())
    setErrors(found)
    if (Object.keys(found).length > 0) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus())
      return
    }
    onSend()
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Fecha y datos" onBack={onBack} />
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          if (!sending) submit()
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
          <FormSection title="Tu pedido">
            <LineList
              lines={cart}
              emptyText="Aún no escoges ningún producto."
              problem={(line) => lineProblem(shop, line)}
              error={errors.lines}
              canAdd={cart.length < MAX_LINES}
              onAdd={onAddMore}
              onEdit={(line) => onEditLine(line as CartLine)}
              canEdit={(line) => shop.products.some((p) => p.id === line.productId)}
              onRemove={(key) => {
                onRemoveLine(key)
                setErrors((e) => ({ ...e, lines: undefined }))
              }}
            />
          </FormSection>

          <FormSection title="¿Algo más?">
            <Field label="Cuéntanos tu idea (opcional)" htmlFor="p-diseno" hint="Colores, temática, qué dice el letrero…">
              <textarea id="p-diseno" rows={3} value={details.design} onChange={(e) => set('design', e.target.value)} className={`${inputClass} h-auto resize-none py-3`} />
            </Field>
            <PhotoField
              label="Foto de referencia (opcional)"
              alt="Tu foto de referencia"
              hint="Si viste un pastel que te gustó, súbelo aquí."
              photo={details.photo}
              onChange={(photo) => set('photo', photo)}
            />
          </FormSection>

          <FormSection title="Fecha y entrega">
            <div className="flex gap-3">
              <Field label="Fecha" htmlFor="p-fecha" error={errors.day}>
                <TextInput id="p-fecha" type="date" min={tomorrow} value={details.day} invalid={!!errors.day} onChange={(e) => set('day', e.target.value)} />
              </Field>
              <Field label="Hora" htmlFor="p-hora" error={errors.time}>
                <TextInput id="p-hora" type="time" step={900} value={details.time} invalid={!!errors.time} onChange={(e) => set('time', e.target.value)} />
              </Field>
            </div>
            <Choice
              label="Cómo lo recibes"
              value={details.method}
              onChange={(v) => set('method', v)}
              options={[
                { value: 'pickup', label: 'Recoger en tienda' },
                { value: 'delivery', label: shop.deliveryFee > 0 ? `A domicilio · ${formatPrice(shop.deliveryFee)}` : 'A domicilio' },
              ]}
            />
            {details.method === 'delivery' && (
              <Field label="Dirección y referencias" htmlFor="p-direccion" error={errors.address}>
                <TextInput id="p-direccion" autoComplete="street-address" value={details.address} invalid={!!errors.address} onChange={(e) => set('address', e.target.value)} />
              </Field>
            )}
          </FormSection>

          <FormSection title="Tus datos">
            <Field label="Nombre" htmlFor="p-nombre" error={errors.name}>
              <TextInput id="p-nombre" autoComplete="name" value={details.name} invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
            </Field>
            <Field label="WhatsApp" htmlFor="p-telefono" hint="Ahí te confirmamos el pedido." error={errors.phone}>
              <TextInput id="p-telefono" type="tel" inputMode="tel" autoComplete="tel-national" value={details.phone} invalid={!!errors.phone} onChange={(e) => set('phone', e.target.value)} />
            </Field>
          </FormSection>
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          {!incomplete && details.method === 'delivery' && shop.deliveryFee > 0 && (
            <dl className="flex flex-col gap-0.5 text-label font-normal text-ink-muted">
              <div className="flex justify-between">
                <dt>Productos</dt>
                <dd>{formatPrice(products)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Envío</dt>
                <dd>{formatPrice(shop.deliveryFee)}</dd>
              </div>
            </dl>
          )}
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-label">Total estimado</span>
            <span className="text-amount">{incomplete ? 'Por definir' : formatPrice(estimate(shop, cart, details.method))}</span>
          </div>
          <p className="-mt-1 text-caption text-ink-muted">
            {incomplete ? 'Escoge lo que falta en tus productos para ver el precio.' : `No pagas nada todavía. ${shop.name} te confirma el precio y el anticipo.`}
          </p>
          <div aria-live="polite">{sendError && <p className="text-label font-bold text-unpaid">{sendError}</p>}</div>
          <PrimaryButton type="submit" disabled={sending}>
            {sending ? 'Enviando…' : 'Enviar solicitud'}
          </PrimaryButton>
        </div>
      </form>
    </div>
  )
}
