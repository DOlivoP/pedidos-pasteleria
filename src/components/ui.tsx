import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { goBack } from '../router'
import { BackIcon, SearchIcon } from './icons'
import { Link } from './Link'

/* Piezas pequeñas que se repiten en varias pantallas. */

export const inputClass =
  'h-12 w-full rounded-md border-[1.5px] border-borde-control bg-superficie px-4 text-tinta placeholder:text-tinta-suave/70'

export function BackHeader({ title, fallback = '/', action }: { title: string; fallback?: string; action?: ReactNode }) {
  return (
    <header className="flex shrink-0 items-center gap-1 pt-4 pr-4 pb-2 pl-1">
      <button type="button" aria-label="Volver" onClick={() => goBack(fallback)} className="inline-flex size-12 shrink-0 items-center justify-center text-tinta">
        <BackIcon size={24} />
      </button>
      <h1 className="min-w-0 grow truncate font-titulos text-titulo-pantalla">{title}</h1>
      {action}
    </header>
  )
}

export function SearchButton() {
  return (
    <Link
      to="/buscar"
      aria-label="Buscar un pedido"
      className="ml-auto inline-flex size-12 shrink-0 items-center justify-center rounded-pill border border-borde bg-superficie text-tinta"
    >
      <SearchIcon />
    </Link>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`flex flex-col gap-3 rounded-lg border border-borde bg-superficie p-4 ${className}`}>{children}</section>
}

export function PrimaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`flex h-13 w-full items-center justify-center gap-2 rounded-md bg-rosa-fuerte font-bold text-white active:bg-rosa-fuerte-presionado disabled:opacity-60 ${className}`}
    />
  )
}

export function SecondaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-borde-control bg-superficie px-4 text-etiqueta text-tinta disabled:opacity-60 ${className}`}
    />
  )
}

export function Field({ label, htmlFor, hint, error, children }: { label: string; htmlFor?: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 basis-0 flex-col gap-1">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-etiqueta">
          {label}
        </label>
      ) : (
        <div className="text-etiqueta">{label}</div>
      )}
      {children}
      {hint && !error && <div className="text-detalle text-tinta-suave">{hint}</div>}
      {error && <div className="text-detalle font-bold text-sin-pago">{error}</div>}
    </div>
  )
}

export function TextInput({ invalid, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input {...props} aria-invalid={invalid || undefined} className={`${inputClass} ${invalid ? 'border-sin-pago' : ''} ${className}`} />
}

/** Botones de "escoge uno" (WhatsApp / Facebook / En persona). */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="flex flex-col gap-1" role="group" aria-label={label}>
      <div className="text-etiqueta">{label}</div>
      <div className="flex gap-2">
        {options.map((option) => {
          const selected = option.value === value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`h-12 flex-1 basis-0 rounded-md bg-superficie px-3 text-etiqueta text-tinta ${selected ? 'border-2 border-rosa-fuerte bg-rosa-suave/40' : 'border-[1.5px] border-borde-control'}`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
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
  const buttonClass = 'size-12 shrink-0 rounded-md border-[1.5px] border-borde-control bg-superficie text-[22px] leading-none font-extrabold text-tinta disabled:opacity-40'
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
          className="h-12 w-24 rounded-md border-[1.5px] border-borde-control bg-superficie text-center text-monto text-tinta"
        />
        <button type="button" aria-label={`Agregar ${label.toLocaleLowerCase('es-MX')}`} className={buttonClass} disabled={value >= max} onClick={() => onChange(clamp(value + step))}>
          +
        </button>
      </div>
    </Field>
  )
}
