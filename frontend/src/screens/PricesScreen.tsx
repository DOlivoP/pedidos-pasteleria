import { useState, type ReactNode } from 'react'
import { PlusIcon, TrashIcon } from '../components/icons'
import { ListSkeleton, LoadError } from '../components/states'
import { BackHeader, Field, MoneyInput, PrimaryButton, SecondaryButton, TextInput } from '../components/ui'
import { errorMessage } from '../services/errors'
import { usePrices, useSession } from '../store/context'
import type { PriceList } from '../types/prices'
import { DECORATION_LABELS } from '../utils/quote'

/*
  Pantalla para que la pastelería configure sus precios. Todo el equipo la ve;
  solo la dueña la cambia (la API responde 403 al resto).
*/
export function PricesScreen() {
  const { status, retry, priceList } = usePrices()

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Lista de precios" fallback="/ajustes" />
      {status === 'loading' || (status === 'ready' && !priceList) ? (
        <div className="p-4">
          <ListSkeleton label="Cargando la lista de precios…" />
        </div>
      ) : status === 'error' || !priceList ? (
        <div className="p-4">
          <LoadError onRetry={retry} />
        </div>
      ) : (
        <PricesForm initial={priceList} />
      )}
    </div>
  )
}

/** Un monto mientras se escribe: vacío es NaN, para poder avisar que falta. */
const toAmount = (text: string) => (text === '' ? NaN : Number(text))
const fromAmount = (n: number) => (Number.isNaN(n) ? '' : String(n))

function PricesForm({ initial }: { initial: PriceList }) {
  const { save } = usePrices()
  const canEdit = useSession().user?.role === 'owner'
  const [list, setList] = useState<PriceList>(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const update = (change: (draft: PriceList) => PriceList) => {
    setList((current) => change(current))
    setError('')
    setSaved(false)
  }

  const money = (id: string, label: string, value: number, apply: (draft: PriceList, n: number) => PriceList, hint?: string) => (
    <Field label={label} htmlFor={id} hint={hint}>
      <MoneyInput id={id} value={fromAmount(value)} invalid={Number.isNaN(value)} onChange={(v) => update((d) => apply(d, toAmount(v)))} />
    </Field>
  )

  async function submit() {
    if (hasEmptyAmount(list)) return setError('Llena todos los precios. Si algo no cuesta de más, escribe 0.')
    setSaving(true)
    try {
      await save(list)
      setSaved(true)
    } catch (err) {
      setError(errorMessage(err, 'No pudimos guardar los precios. Intenta otra vez.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      {/* Un fieldset deshabilitado apaga todos los campos y botones de adentro de una vez. Lleva min-w-0 porque el navegador le pone min-width: min-content y se saldría de la pantalla. */}
      <fieldset disabled={!canEdit} className="flex min-h-0 min-w-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        {!canEdit && (
          <p className="rounded-md bg-muted px-3 py-2 text-label text-ink-muted">Solo la dueña puede cambiar los precios. Aquí puedes consultarlos.</p>
        )}
        <Section title="Pasteles" note="Precio por persona de un pastel de un piso.">
          <div className="flex gap-3">
            {money('redondo', 'Redondo', list.cakePerPerson.round, (d, n) => ({ ...d, cakePerPerson: { ...d.cakePerPerson, round: n } }))}
            {money('plancha', 'Plancha', list.cakePerPerson.sheet, (d, n) => ({ ...d, cakePerPerson: { ...d.cakePerPerson, sheet: n } }))}
          </div>
          {money('piso', 'Cada piso extra', list.extraTier, (d, n) => ({ ...d, extraTier: n }))}
        </Section>

        <Section title="Por pieza">
          <div className="flex gap-3">
            {money('cupcake', 'Cupcake', list.cupcake, (d, n) => ({ ...d, cupcake: n }))}
            {money('individual', 'Pastel individual', list.individual, (d, n) => ({ ...d, individual: n }))}
          </div>
        </Section>

        <Section title="Sabores" note="Cuánto cuesta de más por persona o por pieza. Escribe 0 si no cuesta de más.">
          <NamedRows
            kind="sabor"
            rows={list.flavors.map((f) => ({ name: f.name, amount: f.extraPerPortion }))}
            onChange={(rows) => update((d) => ({ ...d, flavors: rows.map((r) => ({ name: r.name, extraPerPortion: r.amount })) }))}
          />
        </Section>

        <Section title="Rellenos" note="Cuánto cuesta de más por persona o por pieza.">
          <NamedRows
            kind="relleno"
            rows={list.fillings.map((f) => ({ name: f.name, amount: f.extraPerPortion }))}
            onChange={(rows) => update((d) => ({ ...d, fillings: rows.map((r) => ({ name: r.name, extraPerPortion: r.amount })) }))}
          />
        </Section>

        <Section title="Decoración" note="Un cargo fijo por pedido.">
          <div className="flex gap-3">
            {(['simple', 'medium', 'elaborate'] as const).map((level) => (
              <div key={level} className="contents">
                {money(`deco-${level}`, DECORATION_LABELS[level], list.decoration[level], (d, n) => ({ ...d, decoration: { ...d.decoration, [level]: n } }))}
              </div>
            ))}
          </div>
        </Section>

        <Section title="Extras" note="Cosas que se agregan con un precio fijo.">
          <NamedRows
            kind="extra"
            rows={list.extras.map((e) => ({ name: e.name, amount: e.price }))}
            onChange={(rows) => update((d) => ({ ...d, extras: rows.map((r) => ({ name: r.name, price: r.amount })) }))}
          />
        </Section>

        <Section title="Entrega">
          {money('envio', 'Envío a domicilio', list.delivery, (d, n) => ({ ...d, delivery: n }), 'Recoger en el local no cuesta.')}
        </Section>
      </fieldset>

      {canEdit && (
        <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          <div aria-live="polite">
            {error && <p className="text-label font-bold text-unpaid">{error}</p>}
            {saved && <p className="text-label text-paid">Precios guardados. Los pedidos nuevos ya usan estos precios.</p>}
          </div>
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar precios'}
          </PrimaryButton>
        </div>
      )}
    </form>
  )
}

function hasEmptyAmount(list: PriceList): boolean {
  const amounts = [
    list.cakePerPerson.round,
    list.cakePerPerson.sheet,
    list.extraTier,
    list.cupcake,
    list.individual,
    list.delivery,
    ...Object.values(list.decoration),
    ...list.flavors.filter((f) => f.name.trim()).map((f) => f.extraPerPortion),
    ...list.fillings.filter((f) => f.name.trim()).map((f) => f.extraPerPortion),
    ...list.extras.filter((e) => e.name.trim()).map((e) => e.price),
  ]
  return amounts.some(Number.isNaN)
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-heading text-section">{title}</h2>
        {note && <p className="text-caption text-ink-muted">{note}</p>}
      </div>
      {children}
    </section>
  )
}

type Row = { name: string; amount: number }

/** Renglones de nombre y monto (sabores, rellenos, extras), con botones para agregar y quitar. */
function NamedRows({ kind, rows, onChange }: { kind: string; rows: Row[]; onChange: (rows: Row[]) => void }) {
  const set = (i: number, change: Partial<Row>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...change } : r)))

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-2">
          <TextInput aria-label={`Nombre del ${kind} ${i + 1}`} value={row.name} onChange={(e) => set(i, { name: e.target.value })} className="min-w-0 flex-[3]" />
          <div className="min-w-0 flex-[2]">
            <MoneyInput
              id={`${kind}-${i}`}
              label={`Precio de ${row.name || `el ${kind} ${i + 1}`}`}
              value={fromAmount(row.amount)}
              invalid={row.name.trim() !== '' && Number.isNaN(row.amount)}
              onChange={(v) => set(i, { amount: toAmount(v) })}
            />
          </div>
          <button
            type="button"
            aria-label={`Quitar ${row.name || `el ${kind} ${i + 1}`}`}
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted"
          >
            <TrashIcon size={20} />
          </button>
        </div>
      ))}
      <SecondaryButton type="button" onClick={() => onChange([...rows, { name: '', amount: 0 }])}>
        <PlusIcon size={18} strokeWidth={2.5} />
        Agregar {kind}
      </SecondaryButton>
    </div>
  )
}
