import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { brandInitial } from '../config/brand'
import { cssVariable, getPalette, PALETTES, type PaletteColors, type PaletteId } from '../config/palettes'
import { errorMessage } from '../services/errors'
import * as photosService from '../services/photosService'
import { brandError, updateBrand, type Shop } from '../services/shopService'
import { useBrand } from '../store/context'
import { usePhotoUrl } from '../utils/usePhotoUrl'
import { CameraIcon, CheckIcon } from './icons'
import { FormSection } from './OrderFields'
import { PhotoPicker } from './photos'
import { Field, PrimaryButton, SecondaryButton, TextInput } from './ui'

/** El logo mientras se edita: el que ya estaba, uno nuevo sin subir, o ninguno. */
type LogoDraft = { kind: 'stored'; id: string } | { kind: 'new'; blob: Blob } | { kind: 'none' }

type Draft = {
  name: string
  slug: string
  palette: PaletteId
  logo: LogoDraft
}

/** Los logos se reducen a 512 px y se guardan en PNG para no perder el fondo transparente. */
const LOGO_SIDE = 512

/**
 * El nombre, el logo, la paleta y el link de la pastelería. Lo usan Personalizar y la
 * configuración inicial; cada pantalla decide qué pasa después de guardar.
 */
export function BrandForm({ shop, submitLabel, onSaved, secondary }: { shop: Shop; submitLabel: string; onSaved: (saved: Shop) => void; secondary?: ReactNode }) {
  const { setBrand } = useBrand()
  const [draft, setDraft] = useState<Draft>({
    name: shop.name,
    slug: shop.slug,
    palette: shop.palette,
    logo: shop.logoPhotoId ? { kind: 'stored', id: shop.logoPhotoId } : { kind: 'none' },
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setError('')
  }

  const slugChanged = draft.slug.trim() !== shop.slug

  async function submit() {
    if (saving) return
    const logoPhotoId = draft.logo.kind === 'stored' ? draft.logo.id : null
    const found = brandError({ name: draft.name, slug: draft.slug, palette: draft.palette, logoPhotoId })
    if (found) {
      setError(found)
      return
    }
    setSaving(true)
    let uploaded: string | undefined
    try {
      if (draft.logo.kind === 'new') uploaded = await photosService.uploadPhoto(draft.logo.blob)
      const saved = await updateBrand({ name: draft.name, slug: draft.slug, palette: draft.palette, logoPhotoId: uploaded ?? logoPhotoId })
      setBrand({ name: saved.name, palette: saved.palette, logoPhotoId: saved.logoPhotoId })
      onSaved(saved)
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
        <Preview name={draft.name.trim() || shop.name} palette={draft.palette} logo={draft.logo} />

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

        <FormSection title="Colores">
          <PalettePicker value={draft.palette} onChange={(value) => set('palette', value)} />
          <p className="text-caption text-ink-muted">Cambian los colores de toda la app y del link para clientes. Todas se leen bien en el celular.</p>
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
          {saving ? 'Guardando…' : submitLabel}
        </PrimaryButton>
        {secondary}
      </div>
    </form>
  )
}

/** Cómo se verá la app con la marca que se está editando, antes de guardarla. */
function Preview({ name, palette, logo }: { name: string; palette: PaletteId; logo: LogoDraft }) {
  // Las clases de adentro (bg-canvas, bg-primary...) leen las variables de color; aquí se
  // cambian solo para la vista previa, así el resto de la pantalla no cambia antes de guardar.
  const style = paletteStyle(getPalette(palette).colors)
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

/** Las variables de color de una paleta, para pintar solo un pedazo de la pantalla. */
function paletteStyle(colors: PaletteColors): CSSProperties {
  const style: Record<string, string> = {}
  for (const token of Object.keys(colors) as (keyof PaletteColors)[]) style[cssVariable(token)] = colors[token]
  return style as CSSProperties
}

/** Una tarjeta por paleta, con sus colores principales para compararlas. */
function PalettePicker({ value, onChange }: { value: PaletteId; onChange: (value: PaletteId) => void }) {
  return (
    <div role="radiogroup" aria-label="Paleta de colores" className="grid grid-cols-2 gap-3">
      {PALETTES.map(({ id, name, colors }) => {
        const selected = id === value
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(id)}
            style={{ backgroundColor: colors.canvas, color: colors.ink }}
            className={`flex min-h-12 flex-col gap-2 rounded-md p-3 text-left ${selected ? 'outline-3 outline-offset-2 outline-ink' : 'border border-line'}`}
          >
            <span aria-hidden="true" className="flex gap-1">
              {[colors.primary, colors.primarySoft, colors.surface].map((c, i) => (
                <span key={i} style={{ backgroundColor: c, borderColor: colors.line }} className="size-6 rounded-pill border" />
              ))}
            </span>
            <span className="flex items-center justify-between gap-1 text-label">
              {name}
              {selected && <CheckIcon size={18} />}
            </span>
          </button>
        )
      })}
    </div>
  )
}
