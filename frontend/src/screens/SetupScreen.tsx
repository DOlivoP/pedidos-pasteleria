import { useEffect, useState, type ReactNode } from 'react'
import { BrandForm } from '../components/BrandForm'
import { LogoFull } from '../components/Logo'
import { ShareLink } from '../components/ShareLink'
import { ListSkeleton, LoadError } from '../components/states'
import { CheckIcon, PlusIcon } from '../components/icons'
import { Link } from '../components/Link'
import { PrimaryButton, SecondaryButton } from '../components/ui'
import { errorMessage } from '../services/errors'
import { applyTemplates, hasTemplate, PRODUCT_TEMPLATES } from '../services/productTemplates'
import { completeSetup, getMyShop, type Shop } from '../services/shopService'
import { navigate, useRoute } from '../router'
import { useBrand, useProducts, useSession } from '../store/context'
import { priceLabel } from '../utils/linePrice'
import { ProductFormScreen } from './ProductFormScreen'

type Step = 'welcome' | 'brand' | 'products' | 'review' | 'link' | 'done'

/** El número de cada paso. Escoger productos y revisarlos son el mismo; la bienvenida y el final no llevan. */
const STEP_NUMBER: Partial<Record<Step, number>> = { brand: 1, products: 2, review: 2, link: 3 }
const STEP_COUNT = 3

const TITLES: Partial<Record<Step, string>> = {
  brand: 'Tu pastelería',
  products: '¿Qué vendes?',
  review: 'Revisa tus productos',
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
  // Las plantillas que ya se guardaron. Al regresar a la lista solo se aplica lo que cambie.
  const [applied, setApplied] = useState<string[]>()
  const route = useRoute()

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

  // Editar y Agregar abren el formulario de Ajustes con su misma ruta; al regresar, sigue la revisión.
  if (step === 'review' && route.name === 'product') {
    return <ProductFormScreen key={route.id ?? 'nuevo'} id={route.id} group={route.group} inSetup />
  }

  const number = STEP_NUMBER[step] ?? 0
  const skip = (to: Step) => (
    <SecondaryButton type="button" onClick={() => setStep(to)}>
      Omitir este paso
    </SecondaryButton>
  )

  let body: ReactNode
  if (step === 'welcome') {
    body = <Welcome onStart={() => setStep('brand')} />
  } else if (step === 'done') {
    body = <Done skippedProducts={!applied} />
  } else if (!shop) {
    body = (
      <div className="p-4">
        {failed ? (
          <LoadError
            title="No pudimos cargar tu pastelería"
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
    body = (
      <ProductsStep
        applied={applied}
        onNext={(chosen) => {
          setApplied(chosen)
          // Si se recargó con un producto abierto, su ruta sigue en la dirección y lo volvería a abrir.
          navigate('/', { replace: true })
          setStep('review')
        }}
        skip={skip('link')}
      />
    )
  } else if (step === 'review') {
    body = <ReviewStep onBack={() => setStep('products')} onNext={() => setStep('link')} />
  } else {
    body = <LinkStep shop={shop} onNext={() => setStep('done')} />
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {number > 0 && (
        <header className="flex shrink-0 flex-col gap-2 px-4 pt-4 pb-2">
          <div className="text-caption text-ink-muted">
            Paso {number} de {STEP_COUNT}
          </div>
          <div className="flex gap-1.5" aria-hidden="true">
            {Array.from({ length: STEP_COUNT }, (_, i) => (
              <div key={i} className={`h-1.5 flex-1 rounded-full ${i < number ? 'bg-primary' : 'bg-line'}`} />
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
        <p className="text-ink-muted">Te ayudamos a configurar tu pastelería en 3 pasos.</p>
        <p className="text-caption text-ink-muted">Puedes configurarla en cualquier momento en Ajustes.</p>
      </main>
      <Footer error={error}>
        <PrimaryButton type="button" onClick={onStart} disabled={saving}>
          Empezar
        </PrimaryButton>
        <SecondaryButton type="button" onClick={() => void finish()} disabled={saving}>
          {saving ? 'Un momento…' : 'Omitir configuración'}
        </SecondaryButton>
      </Footer>
    </>
  )
}

/**
 * Marca lo que vende la pastelería y se dejan listos esos productos con precios de ejemplo.
 * Arranca con lo que ya tiene: la cuenta nueva trae pasteles y cupcakes. Lo que desmarque se borra.
 * `applied` es lo que ya guardó, si regresó aquí desde la revisión.
 */
function ProductsStep({ applied, onNext, skip }: { applied?: string[]; onNext: (chosen: string[]) => void; skip: ReactNode }) {
  const { status, retry, products } = useProducts()
  const [selected, setSelected] = useState<string[]>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  if (status === 'error') {
    return (
      <div className="p-4">
        <LoadError onRetry={retry} title="No pudimos cargar tus productos" />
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
  const chosen = selected ?? applied ?? PRODUCT_TEMPLATES.filter((t) => hasTemplate(t, products)).map((t) => t.key)

  async function save() {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await applyTemplates(chosen, products, applied)
      retry()
      onNext(chosen)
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
        <p className="text-ink-muted">Configuramos una lista de productos típicos. Marca los que vendes; después puedes editarlos o agregar otros.</p>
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
                  <span className="font-bold">{template.name}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </main>
      <Footer error={error}>
        <PrimaryButton type="button" onClick={() => void save()} disabled={saving}>
          {saving ? 'Un momento…' : chosen.length === 0 ? 'Agregar mis productos' : 'Editar productos seleccionados'}
        </PrimaryButton>
        {skip}
      </Footer>
    </>
  )
}

/** Los productos que quedaron, para poner sus precios reales antes de compartir el link. */
function ReviewStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { status, retry, products } = useProducts()

  let body: ReactNode
  if (status === 'loading') {
    body = <ListSkeleton label="Cargando tus productos…" />
  } else if (status === 'error') {
    body = <LoadError onRetry={retry} title="No pudimos cargar tus productos" />
  } else {
    body = (
      <>
        <p className="text-ink-muted">
          {products.length > 0 ? 'Los precios son de ejemplo. Cámbialos por los tuyos antes de compartir tu link.' : 'Todavía no tienes productos. Agrega el primero ahora o después en Ajustes.'}
        </p>
        {products.length > 0 && (
          <ul className="overflow-hidden rounded-lg border border-line bg-surface">
            {products.map((product) => (
              <li key={product.id} className="flex items-center gap-2 border-b border-line py-2 pr-1 pl-4 last:border-b-0">
                <div className="min-w-0 grow">
                  <div className="font-bold break-words">{product.name}</div>
                  <div className="text-label font-normal text-ink-muted">{priceLabel(product)}</div>
                </div>
                <Link
                  to={`/ajustes/productos/${encodeURIComponent(product.id)}`}
                  aria-label={`Editar ${product.name}`}
                  className="inline-flex h-12 shrink-0 items-center px-3 text-label text-primary-ink no-underline"
                >
                  Editar
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link
          to="/ajustes/productos/nuevo"
          className="flex h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-line-strong bg-surface text-label text-ink no-underline"
        >
          <PlusIcon size={18} /> Agregar producto
        </Link>
      </>
    )
  }

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">{body}</main>
      <Footer>
        <PrimaryButton type="button" onClick={onNext}>
          {status === 'ready' && products.length === 0 ? 'Seguir sin productos' : 'Guardar productos'}
        </PrimaryButton>
        <SecondaryButton type="button" onClick={onBack}>
          Regresar
        </SecondaryButton>
      </Footer>
    </>
  )
}

function LinkStep({ shop, onNext }: { shop: Shop; onNext: () => void }) {
  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        <p className="text-ink-muted">Comparte este link para que tus clientes hagan su pedido. Tú lo revisas en Solicitudes antes de aceptarlo.</p>
        <ShareLink shop={shop} inSetup />
      </main>
      <Footer>
        <PrimaryButton type="button" onClick={onNext}>
          Terminar configuración
        </PrimaryButton>
      </Footer>
    </>
  )
}

/** Quien omitió sus productos no vio el aviso de los precios de ejemplo, así que sale aquí. */
function Done({ skippedProducts }: { skippedProducts: boolean }) {
  const { finish, saving, error } = useFinish()
  const { products } = useProducts()
  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-4 overflow-y-auto px-6 py-8 text-center">
        <h1 className="font-heading text-title">Tu pastelería está lista</h1>
        <p className="text-ink-muted">Ya puedes registrar pedidos. En Ajustes puedes agregar fotos de tus productos e invitar a tu equipo.</p>
        {skippedProducts && products.length > 0 && <p className="text-ink-muted">Tus productos tienen precios de ejemplo. Cámbialos en Ajustes antes de compartir tu link.</p>}
      </main>
      <Footer error={error}>
        <PrimaryButton type="button" onClick={() => void finish()} disabled={saving}>
          {saving ? 'Un momento…' : 'Ir a mis pedidos'}
        </PrimaryButton>
      </Footer>
    </>
  )
}
