import { useState } from 'react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { goBack } from '../router'
import { BackIcon, SearchIcon } from './icons'
import { Link } from './Link'

/* Piezas pequeñas que se repiten en varias pantallas. */

export const inputClass =
  'h-12 w-full rounded-md border-[1.5px] border-line-strong bg-surface px-4 text-ink placeholder:text-ink-muted/70'

/**
 * `onBack` cambia lo que hace la flecha, para las vistas que viven dentro de una misma pantalla.
 * `showBack` la quita, para las pantallas que en computadora van junto a su lista.
 */
export function BackHeader({
  title,
  fallback = '/',
  action,
  onBack,
  showBack = true,
}: {
  title: string
  fallback?: string
  action?: ReactNode
  onBack?: () => void
  showBack?: boolean
}) {
  return (
    <header className={`flex shrink-0 items-center gap-1 pt-4 pr-4 pb-2 ${showBack ? 'pl-1' : 'pl-5'}`}>
      {showBack && (
        <button type="button" aria-label="Volver" onClick={() => (onBack ? onBack() : goBack(fallback))} className="inline-flex size-12 shrink-0 items-center justify-center text-ink">
          <BackIcon size={24} />
        </button>
      )}
      <h1 className="min-w-0 grow truncate font-heading text-title">{title}</h1>
      {action}
    </header>
  )
}

export function SearchButton() {
  return (
    <Link
      to="/buscar"
      aria-label="Buscar un pedido"
      className="ml-auto inline-flex size-12 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink"
    >
      <SearchIcon />
    </Link>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 ${className}`}>{children}</section>
}

export function PrimaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`flex h-13 w-full items-center justify-center gap-2 rounded-md bg-primary font-bold text-white hover:bg-primary-hover active:bg-primary-hover disabled:opacity-60 ${className}`}
    />
  )
}

export function SecondaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface px-4 text-label text-ink disabled:opacity-60 ${className}`}
    />
  )
}

export function Field({ label, htmlFor, hint, error, children }: { label: string; htmlFor?: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 basis-0 flex-col gap-1">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-label">
          {label}
        </label>
      ) : (
        <div className="text-label">{label}</div>
      )}
      {children}
      {hint && !error && <div className="text-caption text-ink-muted">{hint}</div>}
      {error && <div className="text-caption font-bold text-unpaid">{error}</div>}
    </div>
  )
}

export function TextInput({ invalid, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input {...props} aria-invalid={invalid || undefined} className={`${inputClass} ${invalid ? 'border-unpaid' : ''} ${className}`} />
}

/** Botones de "escoge uno" (WhatsApp / Facebook / En persona). */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  hint?: string
}) {
  return (
    <div className="flex flex-col gap-1" role="group" aria-label={label}>
      <div className="text-label">{label}</div>
      <div className="flex gap-2">
        {options.map((option) => {
          const selected = option.value === value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`h-12 flex-1 basis-0 rounded-md bg-surface px-3 text-label text-ink ${selected ? 'border-2 border-primary bg-primary-soft/40' : 'border-[1.5px] border-line-strong'}`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
      {hint && <div className="text-caption text-ink-muted">{hint}</div>}
    </div>
  )
}

/** Un número con botones de − y +. */
export function Stepper({
  id,
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  hint,
}: {
  id: string
  label: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step?: number
  hint?: string
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n))
  const buttonClass = 'size-12 shrink-0 rounded-md border-[1.5px] border-line-strong bg-surface text-[22px] leading-none font-bold text-ink disabled:opacity-40'
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Quitar ${label.toLocaleLowerCase('es-MX')}`} className={buttonClass} disabled={value <= min} onClick={() => onChange(clamp(value - step))}>
          −
        </button>
        <input
          id={id}
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, ''))
            onChange(Number.isFinite(n) ? Math.min(max, n) : min)
          }}
          onBlur={() => onChange(clamp(value))}
          className="h-12 w-24 rounded-md border-[1.5px] border-line-strong bg-surface text-center text-amount text-ink"
        />
        <button type="button" aria-label={`Agregar ${label.toLocaleLowerCase('es-MX')}`} className={buttonClass} disabled={value >= max} onClick={() => onChange(clamp(value + step))}>
          +
        </button>
      </div>
    </Field>
  )
}

/** Campo para pesos enteros, con el signo $ al inicio. Solo deja escribir dígitos. */
export function MoneyInput({ id, value, onChange, invalid, label }: { id: string; value: string; onChange: (value: string) => void; invalid?: boolean; /** Solo si no hay un <label> visible. */ label?: string }) {
  return (
    <div className={`flex h-12 items-center gap-1 rounded-md border-[1.5px] bg-surface px-4 ${invalid ? 'border-unpaid' : 'border-line-strong'}`}>
      <span className="text-ink-muted" aria-hidden="true">
        $
      </span>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        aria-label={label}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))}
        className="h-11 min-w-0 grow bg-transparent text-ink outline-none"
      />
    </div>
  )
}

/** Un interruptor de sí o no, con su título y una explicación que cambia según el estado. */
export function Switch({
  label,
  checked,
  onChange,
  description,
  disabled,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  description?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-line bg-surface px-4 py-2 text-left disabled:opacity-60"
    >
      <span>
        <span className="block font-bold">{label}</span>
        {description && <span className="block text-caption text-ink-muted">{description}</span>}
      </span>
      <span aria-hidden="true" className={`flex h-7 w-12 shrink-0 items-center rounded-pill p-0.5 ${checked ? 'justify-end bg-primary' : 'justify-start bg-line-strong'}`}>
        <span className="size-6 rounded-pill bg-white" />
      </span>
    </button>
  )
}

/** Un botón que se prende y se apaga, como una opción de un grupo. */
export function ChipButton({ selected, onClick, children, disabled }: { selected: boolean; onClick?: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-11 rounded-pill px-4 text-label ${selected ? 'border-2 border-primary bg-primary-soft text-ink' : 'border-[1.5px] border-line-strong bg-surface text-ink'} disabled:cursor-default`}
    >
      {children}
    </button>
  )
}

/** Una sección de formulario con su título. */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-heading text-section">{title}</h2>
      {children}
    </section>
  )
}

/**
 * Un campo de contraseña con botón para verla. En el celular es fácil equivocarse al escribir,
 * y ver lo que se tecleó evita pedir la contraseña dos veces.
 */
export function PasswordInput({ invalid, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={invalid || undefined}
        className={`${inputClass} pr-24 ${invalid ? 'border-unpaid' : ''} ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 h-full px-4 text-label text-primary-ink"
      >
        {visible ? 'Ocultar' : 'Mostrar'}
      </button>
    </div>
  )
}
