import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { brandInitial } from '../config/brand'
import { CameraIcon, CheckIcon } from '../components/icons'
import { PhotoPicker } from '../components/photos'
import { FormSection } from '../components/OrderFields'
import { ListSkeleton, LoadError } from '../components/states'
import { BackHeader, Field, PrimaryButton, SecondaryButton, TextInput } from '../components/ui'
import { errorMessage } from '../services/errors'
import * as photosService from '../services/photosService'
import { brandError, getMyShop, updateBrand, type Shop } from '../services/shopService'
import { goBack } from '../router'
import { useBrand, useOrders } from '../store/context'
import { BRAND_PALETTE, contrastWithWhite, MIN_CONTRAST, normalizeColor, readableWithWhite } from '../utils/brandRules'
import { usePhotoUrl } from '../utils/usePhotoUrl'

/** El logo mientras se edita: el que ya estaba, uno nuevo sin subir, o ninguno. */
type LogoDraft = { kind: 'stored'; id: string } | { kind: 'new'; blob: Blob } | { kind: 'none' }

type Draft = {
  name: string
  slug: string
  primaryColor: string
  logo: LogoDraft
}

/** Los logos se reducen a 512 px y se guardan en PNG para no perder el fondo transparente. */
const LOGO_SIDE = 512

/** Personalizar: el nombre, el link, el color y el logo de la pastelería. */
export function BrandScreen() {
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

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Personalizar" fallback="/ajustes" />
      {shop ? (
        <BrandForm shop={shop} />
      ) : (
        <div className="p-4">
          {failed ? (
            <LoadError
              onRetry={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}
            />
          ) : (
            <ListSkeleton label="Cargando tu marca…" />
          )}
        </div>
      )}
    </div>
  )
}

function BrandForm({ shop }: { shop: Shop }) {
  const { setBrand } = useBrand()
  const { showSuccess } = useOrders()
  const [draft, setDraft] = useState<Draft>({
    name: shop.name,
    slug: shop.slug,
    primaryColor: shop.primaryColor,
    logo: shop.logoPhotoId ? { kind: 'stored', id: shop.logoPhotoId } : { kind: 'none' },
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setError('')
  }

  const color = normalizeColor(draft.primaryColor) ?? shop.primaryColor
  const readable = readableWithWhite(color)
  const slugChanged = draft.slug.trim() !== shop.slug

  async function submit() {
    if (saving) return
    const logoPhotoId = draft.logo.kind === 'stored' ? draft.logo.id : null
    const found = brandError({ name: draft.name, slug: draft.slug, primaryColor: draft.primaryColor, logoPhotoId })
    if (found) {
      setError(found)
      return
    }
    setSaving(true)
    let uploaded: string | undefined
    try {
      if (draft.logo.kind === 'new') uploaded = await photosService.uploadPhoto(draft.logo.blob)
      const saved = await updateBrand({ name: draft.name, slug: draft.slug, primaryColor: draft.primaryColor, logoPhotoId: uploaded ?? logoPhotoId })
      setBrand({ name: saved.name, primaryColor: saved.primaryColor, logoPhotoId: saved.logoPhotoId })
      showSuccess('Guardamos tu marca.')
      goBack('/ajustes')
    } catch (e) {
      // El logo nuevo ya se subió pero la marca no se guardó: se borra para no dejarlo sin usar.
      if (uploaded) void photosService.deletePhoto(uploaded)
      setError(errorMessage(e, 'No pudimos guardar tu marca. Revisa tu conexión e intenta otra vez.'))
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        <Preview name={draft.name.trim() || shop.name} color={color} logo={draft.logo} />

        <FormSection title="Nombre">
          <Field label="Nombre de la pastelería" htmlFor="marca-nombre" hint="Sale en la app, en el link y en los mensajes de WhatsApp.">
            <TextInput id="marca-nombre" value={draft.name} maxLength={120} onChange={(e) => set('name', e.target.value)} />
          </Field>
        </FormSection>

        <FormSection title="Logo">
          <div className="flex flex-col gap-2">
            <PhotoPicker
              onPick={(blob) => set('logo', { kind: 'new', blob })}
              maxSide={LOGO_SIDE}
              type="image/png"
              className="flex h-11 items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface text-label"
            >
              <CameraIcon size={18} /> {draft.logo.kind === 'none' ? 'Subir logo' : 'Cambiar logo'}
            </PhotoPicker>
            {draft.logo.kind !== 'none' && (
              <SecondaryButton type="button" onClick={() => set('logo', { kind: 'none' })} className="h-11 text-unpaid">
                Quitar logo
              </SecondaryButton>
            )}
            <p className="text-caption text-ink-muted">Se ve mejor un PNG con fondo transparente. Sin logo, la app usa la inicial del nombre.</p>
          </div>
        </FormSection>

        <FormSection title="Color">
          <ColorPicker value={draft.primaryColor} onChange={(value) => set('primaryColor', value)} />
          {readable ? (
            <p className="text-caption text-ink-muted">Se lee bien con texto blanco (contraste de {contrastWithWhite(color).toFixed(1)} a 1).</p>
          ) : (
            <p role="alert" className="text-label font-bold text-unpaid">
              Ese color es muy claro: el texto blanco de los botones no se leería (contraste de {contrastWithWhite(color).toFixed(1)} a 1, se necesita {MIN_CONTRAST}). Escoge uno más oscuro.
            </p>
          )}
        </FormSection>

        <FormSection title="Link para clientes">
          <Field label="Cómo termina tu link" htmlFor="marca-link" hint="Minúsculas sin acentos, números y guiones. Ej. dulce-lupe">
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-label font-normal text-ink-muted">#/p/</span>
              <TextInput
                id="marca-link"
                value={draft.slug}
                maxLength={50}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                onChange={(e) => set('slug', e.target.value.toLowerCase().replace(/\s+/g, '-'))}
              />
            </div>
          </Field>
          {slugChanged && (
            <p className="rounded-md bg-deposit-soft px-3 py-2 text-caption text-deposit">
              El link anterior dejará de funcionar. Si ya lo compartiste en tus redes, comparte el nuevo.
            </p>
          )}
        </FormSection>
      </div>

      <div className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        {error && (
          <p role="alert" className="text-label font-bold text-unpaid">
            {error}
          </p>
        )}
        <PrimaryButton type="submit" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar'}
        </PrimaryButton>
      </div>
    </form>
  )
}

/** Cómo se verá la app con la marca que se está editando, antes de guardarla. */
function Preview({ name, color, logo }: { name: string; color: string; logo: LogoDraft }) {
  // Las clases bg-primary de adentro leen --color-primary; aquí se cambia solo para la vista previa.
  const style = { '--color-primary': color } as CSSProperties
  return (
    <section aria-label="Vista previa" style={style} className="flex flex-col gap-3 rounded-lg border border-line bg-canvas p-4">
      <div className="text-caption text-ink-muted">Vista previa</div>
      <div className="flex items-center gap-3">
        <LogoPreview name={name} logo={logo} />
        <div className="min-w-0 font-heading text-section break-words">{name}</div>
      </div>
      <div aria-hidden="true" className="flex h-12 items-center justify-center rounded-md bg-primary font-bold text-white">
        Guardar pedido
      </div>
    </section>
  )
}

const logoBox = 'inline-flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-surface'

function LogoPreview({ name, logo }: { name: string; logo: LogoDraft }) {
  const stored = usePhotoUrl(logo.kind === 'stored' ? logo.id : undefined, true)
  if (logo.kind === 'new') return <NewLogo blob={logo.blob} />
  if (logo.kind === 'stored' && stored.status === 'ready') {
    return (
      <span className={logoBox}>
        <img src={stored.url} alt="Logo" className="size-13 object-contain" />
      </span>
    )
  }
  return (
    <span aria-hidden="true" className="inline-flex size-14 shrink-0 items-center justify-center rounded-md bg-primary font-heading text-2xl font-bold text-white">
      {brandInitial(name)}
    </span>
  )
}

/** Un logo que todavía no se sube. Como BlobPhoto: la dirección se pone directo en el <img>. */
function NewLogo({ blob }: { blob: Blob }) {
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (img.current) img.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return (
    <span className={logoBox}>
      <img ref={img} alt="Logo nuevo" className="size-13 object-contain" />
    </span>
  )
}

/** Los colores probados y un selector libre para cualquier otro. */
function ColorPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const current = normalizeColor(value)
  const inPalette = BRAND_PALETTE.some((p) => p.color === current)
  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Colores sugeridos" className="grid grid-cols-4 gap-3">
        {BRAND_PALETTE.map(({ color, name }) => {
          const selected = color === current
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={name}
              onClick={() => onChange(color)}
              style={{ backgroundColor: color }}
              className={`flex h-12 items-center justify-center rounded-md text-white ${selected ? 'outline-3 outline-offset-2 outline-ink' : ''}`}
            >
              {selected && <CheckIcon size={22} />}
            </button>
          )
        })}
      </div>
      <label className={`flex min-h-12 items-center gap-3 rounded-md border-[1.5px] bg-surface px-3 ${inPalette ? 'border-line-strong' : 'border-ink'}`}>
        <input type="color" value={current ?? '#000000'} onChange={(e) => onChange(e.target.value)} className="size-8 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" />
        <span className="grow text-label">Otro color</span>
        {!inPalette && current && <span className="text-caption text-ink-muted">{current}</span>}
      </label>
    </div>
  )
}
