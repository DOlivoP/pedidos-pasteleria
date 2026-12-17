import { useEffect, useState, type ReactNode } from 'react'
import { BrandForm } from '../components/BrandForm'
import { LogoFull } from '../components/Logo'
import { ShareLink } from '../components/ShareLink'
import { ListSkeleton, LoadError } from '../components/states'
import { CheckIcon } from '../components/icons'
import { PrimaryButton, SecondaryButton } from '../components/ui'
import { errorMessage } from '../services/errors'
import { applyTemplates, hasTemplate, PRODUCT_TEMPLATES } from '../services/productTemplates'
import { completeSetup, getMyShop, type Shop } from '../services/shopService'
import { navigate } from '../router'
import { useBrand, useProducts, useSession } from '../store/context'

type Step = 'welcome' | 'brand' | 'products' | 'link' | 'done'

/** Los pasos que llevan número; la bienvenida y el final no cuentan. */
const NUMBERED: Step[] = ['brand', 'products', 'link']

const TITLES: Partial<Record<Step, string>> = {
  brand: 'Tu pastelería',
  products: '¿Qué vendes?',
  link: 'Tu link para clientes',
}

/**
 * La configuración inicial: la ve la dueña la primera vez que entra a una pastelería nueva.
 * Cada paso guarda por su cuenta y se puede saltar; todo se puede cambiar después en Ajustes.
 */
export function SetupScreen() {
  const [step, setStep] = useState<Step>('welcome')
  const [shop, setShop] = useState<Shop>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    getMyShop().then(
      (found) => !cancelled && setShop(found),
      (error) => {
        console.error('No se pudo cargar la pastelería', error)
        if (!cancelled) setFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const number = NUMBERED.indexOf(step) + 1
  const skip = (to: Step) => (
    <SecondaryButton type="button" onClick={() => setStep(to)}>
      Saltar este paso
    </SecondaryButton>
  )

  let body: ReactNode
  if (step === 'welcome') {
    body = <Welcome onStart={() => setStep('brand')} />
  } else if (step === 'done') {
    body = <Done />
  } else if (!shop) {
    body = (
      <div className="p-4">
        {failed ? (
          <LoadError
            onRetry={() => {
              setFailed(false)
              setAttempt((n) => n + 1)
            }}
          />
        ) : (
          <ListSkeleton label="Cargando tu pastelería…" />
        )}
      </div>
    )
  } else if (step === 'brand') {
    body = (
      <BrandForm
        shop={shop}
        submitLabel="Guardar y seguir"
        onSaved={(saved) => {
          setShop(saved)
          setStep('products')
        }}
        secondary={skip('products')}
      />
    )
  } else if (step === 'products') {
    body = <ProductsStep onNext={() => setStep('link')} skip={skip('link')} />
  } else {
    body = <LinkStep shop={shop} onNext={() => setStep('done')} />
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {number > 0 && (
        <header className="flex shrink-0 flex-col gap-2 px-4 pt-4 pb-2">
          <div className="text-caption text-ink-muted">
            Paso {number} de {NUMBERED.length}
          </div>
          <div className="flex gap-1.5" aria-hidden="true">
            {NUMBERED.map((s, i) => (
              <div key={s} className={`h-1.5 flex-1 rounded-full ${i < number ? 'bg-primary' : 'bg-line'}`} />
            ))}
          </div>
          <h1 className="font-heading text-title">{TITLES[step]}</h1>
        </header>
      )}
      {body}
    </div>
  )
}

/** Marca la configuración como terminada y lleva a Pedidos de hoy. Si falla, avisa y deja reintentar. */
function useFinish() {
  const { finishSetup } = useBrand()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function finish() {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await completeSetup()
      finishSetup()
      navigate('/', { replace: true })
    } catch (e) {
      setError(errorMessage(e, 'No pudimos guardar que terminaste. Revisa tu conexión e intenta otra vez.'))
      setSaving(false)
    }
  }

  return { finish, saving, error }
}

function Footer({ children, error }: { children: ReactNode; error?: string }) {
  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
      {error && (
        <p role="alert" className="text-label font-bold text-unpaid">
          {error}
        </p>
      )}
      {children}
    </div>
  )
}

function Welcome({ onStart }: { onStart: () => void }) {
  const { user } = useSession()
  const { finish, saving, error } = useFinish()
  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-4 overflow-y-auto px-6 py-8 text-center">
        <LogoFull />
        <h1 className="font-heading text-title">Hola, {user?.name}</h1>
        <p className="text-ink-muted">Vamos a dejar lista tu pastelería en 3 pasos: tu nombre y logo, lo que vendes y el link para que tus clientes te hagan pedidos.</p>
        <p className="text-caption text-ink-muted">Toma unos minutos. Todo se puede cambiar después en Ajustes.</p>
      </main>
      <Footer error={error}>
        <PrimaryButton type="button" onClick={onStart} disabled={saving}>
          Empezar
        </PrimaryButton>
        <SecondaryButton type="button" onClick={() => void finish()} disabled={saving}>
          {saving ? 'Un momento…' : 'Lo hago después'}
        </SecondaryButton>
      </Footer>
    </>
  )
}

/**
 * Marca lo que vende la pastelería y se dejan listos esos productos con precios de ejemplo.
 * Arranca con lo que ya tiene: la cuenta nueva trae pasteles y cupcakes. Lo que desmarque se borra.
 */
function ProductsStep({ onNext, skip }: { onNext: () => void; skip: ReactNode }) {
  const { status, retry, products } = useProducts()
  const [selected, setSelected] = useState<string[]>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  if (status === 'error') {
    return (
      <div className="p-4">
        <LoadError onRetry={retry} />
      </div>
    )
  }
  if (status === 'loading') {
    return (
      <div className="p-4">
        <ListSkeleton label="Cargando tus productos…" />
      </div>
    )
  }

  // Lo que ya tiene queda marcado hasta que la dueña toque algo.
  const chosen = selected ?? PRODUCT_TEMPLATES.filter((t) => hasTemplate(t, products)).map((t) => t.key)
  const count = PRODUCT_TEMPLATES.filter((t) => chosen.includes(t.key)).reduce((n, t) => n + t.products.length, 0)

  async function save() {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await applyTemplates(chosen, products)
      retry()
      onNext()
    } catch (e) {
      setError(errorMessage(e, 'No pudimos guardar tus productos. Revisa tu conexión e intenta otra vez.'))
      // Lo que alcanzó a guardarse ya está; se recarga para que la lista lo refleje.
      retry()
      setSaving(false)
    }
  }

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        <p className="text-ink-muted">Marca lo que haces y te los dejamos listos con opciones y precios de ejemplo. Después los ajustas a los tuyos.</p>
        <ul className="flex flex-col gap-2">
          {PRODUCT_TEMPLATES.map((template) => {
            const on = chosen.includes(template.key)
            return (
              <li key={template.key}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => setSelected(on ? chosen.filter((k) => k !== template.key) : [...chosen, template.key])}
                  className={`flex min-h-16 w-full items-center gap-3 rounded-lg px-4 py-2 text-left ${on ? 'border-2 border-primary bg-primary-soft' : 'border-[1.5px] border-line bg-surface'}`}
                >
                  <span aria-hidden="true" className={`flex size-7 shrink-0 items-center justify-center rounded-md ${on ? 'bg-primary text-white' : 'border-[1.5px] border-line-strong bg-surface'}`}>
                    {on && <CheckIcon size={18} strokeWidth={3} />}
                  </span>
                  <span>
                    <span className="block font-bold">{template.name}</span>
                    <span className="block text-label font-normal text-ink-muted">{template.description}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="text-caption text-ink-muted">¿Vendes otra cosa? La agregas en Ajustes, Productos.</p>
      </main>
      <Footer error={error}>
        <PrimaryButton type="button" onClick={() => void save()} disabled={saving}>
          {saving ? 'Guardando…' : count === 0 ? 'Seguir sin productos' : `Seguir con ${count} ${count === 1 ? 'producto' : 'productos'}`}
        </PrimaryButton>
        {skip}
      </Footer>
    </>
  )
}

function LinkStep({ shop, onNext }: { shop: Shop; onNext: () => void }) {
  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        <p className="text-ink-muted">Pégalo en tu WhatsApp, Facebook o Instagram, o mándalo a tus clientes. Desde Solicitudes conviertes lo que te pidan en un pedido.</p>
        <ShareLink shop={shop} whatsapp />
      </main>
      <Footer>
        <PrimaryButton type="button" onClick={onNext}>
          Seguir
        </PrimaryButton>
      </Footer>
    </>
  )
}

function Done() {
  const { finish, saving, error } = useFinish()
  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-4 overflow-y-auto px-6 py-8 text-center">
        <h1 className="font-heading text-title">Tu pastelería está lista</h1>
        <p className="text-ink-muted">Ya puedes capturar pedidos. Cuando quieras, en Ajustes agregas fotos de tus pasteles al catálogo e invitas a tu equipo.</p>
      </main>
      <Footer error={error}>
        <PrimaryButton type="button" onClick={() => void finish()} disabled={saving}>
          {saving ? 'Un momento…' : 'Ir a mis pedidos'}
        </PrimaryButton>
      </Footer>
    </>
  )
}
