import { brandInitial } from '../config/brand'
import { useBrand, type CurrentBrand } from '../store/context'
import { usePhotoUrl } from '../utils/usePhotoUrl'

type LogoProps = {
  /** Otra marca, por ejemplo la de la pastelería del link público. Sin esto, la de la app. */
  brand?: Pick<CurrentBrand, 'name' | 'logoPhotoId'>
}

function useLogo({ brand }: LogoProps) {
  const current = useBrand().brand
  const { name, logoPhotoId } = brand ?? current
  // Los logos son públicos (salen en el link), así que se piden sin sesión: también en la pantalla de entrada.
  const photo = usePhotoUrl(logoPhotoId ?? undefined, true)
  const url = logoPhotoId && photo.status === 'ready' ? photo.url : undefined
  return { name, url }
}

/** El logo dentro de un cuadro, para el encabezado. Sin logo, o mientras carga, muestra la inicial. */
export function LogoBadge(props: LogoProps) {
  const { name, url } = useLogo(props)
  return (
    <span className={`inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md ${url ? 'border border-line bg-surface' : 'bg-primary'}`}>
      {url ? (
        <img src={url} alt={name} className="size-10 object-contain" />
      ) : (
        <span role="img" aria-label={name} className="font-heading text-[20px] leading-none font-bold text-white">
          {brandInitial(name)}
        </span>
      )}
    </span>
  )
}

/** El logo grande con el nombre, para la pantalla de entrada y la de carga. */
export function LogoFull(props: LogoProps) {
  const { name, url } = useLogo(props)
  return (
    <div className="flex flex-col items-center gap-3">
      {url ? (
        <img src={url} alt="" className="size-24 object-contain" />
      ) : (
        <span aria-hidden="true" className="inline-flex size-20 items-center justify-center rounded-lg bg-primary font-heading text-4xl leading-none font-bold text-white">
          {brandInitial(name)}
        </span>
      )}
      <span className="font-heading text-title">{name}</span>
    </div>
  )
}
