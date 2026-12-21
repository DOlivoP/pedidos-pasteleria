import { useState } from 'react'
import { goBack } from '../router'
import { groupRule } from '../utils/linePrice'
import { formatPrice } from '../utils/payments'
import { amount, checkGroup, emptyOption, type GroupDraft, type OptionDraft } from '../utils/productForm'
import { PlusIcon, TrashIcon } from './icons'
import { BackHeader, ChipButton, Choice, Field, FormSection, MoneyInput, PrimaryButton, Switch, TextInput } from './ui'

/**
 * Editar un grupo de opciones de un producto, como Tamaño o Relleno. Los cambios se
 * quedan en el borrador del producto: se guardan con "Guardar cambios" del producto.
 * Atrás descarta lo que se cambió en el grupo.
 */
export function GroupEditor({
  initial,
  isNew,
  backTo,
  priceTakenBy,
  onSave,
  onDelete,
}: {
  initial: GroupDraft
  isNew: boolean
  /** A dónde regresa si la pantalla se abrió directo, sin historial. */
  backTo: string
  /** El nombre del otro grupo que ya define el precio, si hay. Solo uno puede. */
  priceTakenBy: string | undefined
  onSave: (group: GroupDraft) => void
  onDelete: () => void
}) {
  const [group, setGroup] = useState(initial)
  const [error, setError] = useState<string>()

  const set = (changes: Partial<GroupDraft>) => {
    setGroup((g) => ({ ...g, ...changes }))
    setError(undefined)
  }
  const setOption = (key: string, changes: Partial<OptionDraft>) => set({ options: group.options.map((o) => (o.key === key ? { ...o, ...changes } : o)) })

  function addOption() {
    const option = emptyOption()
    set({ options: [...group.options, option] })
    // El cursor pasa al renglón nuevo para seguir escribiendo.
    requestAnimationFrame(() => document.getElementById(`opcion-${option.key}`)?.focus())
  }

  function save() {
    const result = checkGroup(group)
    if ('error' in result) setError(result.error)
    else onSave(result.group)
  }

  const shown = group.options.filter((o) => o.name.trim())

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title={isNew ? 'Nuevo grupo de opciones' : 'Grupo de opciones'} fallback={backTo} />
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
          <FormSection title="Grupo">
            <Field label="Nombre del grupo" htmlFor="grupo-nombre">
              <TextInput id="grupo-nombre" value={group.name} placeholder="Ej. Tamaño, Sabor o Extras" onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Choice
              label="¿Cuántas puede elegir el cliente?"
              value={group.multiple ? 'varias' : 'una'}
              options={[
                { value: 'una', label: 'Solo una' },
                { value: 'varias', label: 'Varias' },
              ]}
              onChange={(value) => set({ multiple: value === 'varias', setsPrice: value === 'varias' ? false : group.setsPrice })}
            />
            <Switch
              label="Obligatorio"
              checked={group.required}
              onChange={(required) => set({ required, setsPrice: required ? group.setsPrice : false })}
              description="El pedido no se guarda sin elegir una opción."
            />
            <Switch
              label="Define el precio"
              checked={group.setsPrice}
              disabled={!!priceTakenBy}
              // Un grupo que define el precio siempre es obligatorio y de una sola opción.
              onChange={(setsPrice) => set(setsPrice ? { setsPrice, required: true, multiple: false } : { setsPrice })}
              description={priceTakenBy ? `Ya lo define ${priceTakenBy}. Solo un grupo puede.` : 'Cada opción tiene su precio completo, como el tamaño.'}
            />
          </FormSection>

          <FormSection title="Opciones">
            <p className="text-label font-normal text-ink-muted">
              {group.setsPrice ? 'Escribe el precio completo de cada opción.' : 'Escribe cuánto suma cada opción. Déjalo vacío si no suma.'}
            </p>
            <ul className="flex flex-col gap-3">
              {group.options.map((option, index) => (
                <li key={option.key} className="flex items-end gap-2">
                  <div className="min-w-0 grow">
                    <Field label={index === 0 ? 'Nombre' : ''} htmlFor={`opcion-${option.key}`}>
                      <TextInput id={`opcion-${option.key}`} aria-label={index === 0 ? undefined : `Nombre de la opción ${index + 1}`} value={option.name} onChange={(e) => setOption(option.key, { name: e.target.value })} />
                    </Field>
                  </div>
                  <div className="w-28 shrink-0">
                    <Field label={index === 0 ? (group.setsPrice ? 'Precio' : 'Suma') : ''} htmlFor={`precio-${option.key}`}>
                      <MoneyInput id={`precio-${option.key}`} label={index === 0 ? undefined : `Precio de la opción ${index + 1}`} value={option.price} onChange={(price) => setOption(option.key, { price })} />
                    </Field>
                  </div>
                  <button
                    type="button"
                    aria-label={`Quitar ${option.name.trim() || 'esta opción'}`}
                    onClick={() => set({ options: group.options.filter((o) => o.key !== option.key) })}
                    className="inline-flex size-12 shrink-0 items-center justify-center text-ink-muted"
                  >
                    <TrashIcon size={18} />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={addOption} className="flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-line-strong bg-surface text-label">
              <PlusIcon size={18} /> Agregar opción
            </button>
          </FormSection>

          <FormSection title="Así se ve al registrar un pedido">
            <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4" aria-hidden="true">
              <div className="font-bold">{group.name.trim() || 'Nombre del grupo'}</div>
              <div className="text-caption text-ink-muted">{groupRule(group)}</div>
              <div className="flex flex-wrap gap-2">
                {shown.length === 0 ? (
                  <span className="text-label font-normal text-ink-muted">Todavía no hay opciones.</span>
                ) : (
                  shown.map((o, i) => (
                    <ChipButton key={o.key} selected={i === 0 && group.required} disabled>
                      {o.name.trim()}
                      {group.setsPrice ? ` ${formatPrice(amount(o.price))}` : amount(o.price) > 0 ? ` +${formatPrice(amount(o.price))}` : ''}
                    </ChipButton>
                  ))
                )}
              </div>
            </div>
          </FormSection>

          {!isNew && (
            <button type="button" onClick={onDelete} className="h-12 text-label text-unpaid">
              Borrar grupo
            </button>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          {error && (
            <p role="alert" className="text-label font-bold text-unpaid">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => goBack(backTo)} className="h-13 rounded-md px-4 text-label text-ink-muted">
              Cancelar
            </button>
            <PrimaryButton type="submit">Listo</PrimaryButton>
          </div>
        </div>
      </form>
    </div>
  )
}
