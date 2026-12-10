import { brand, brandInitial } from '../config/brand'

/** El logo dentro de un círculo, para el encabezado. Sin logo, muestra la inicial. */
export function LogoBadge() {
  return (
    <span className="inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-primary">
      {brand.logoUrl ? (
        <img src={brand.logoUrl} alt={brand.name} className="size-10 object-contain" />
      ) : (
        <span role="img" aria-label={brand.name} className="font-heading text-[20px] leading-none font-bold text-white">
          {brandInitial()}
        </span>
      )}
    </span>
  )
}

/** El logo grande con el nombre, para la pantalla de entrada y la de carga. */
export function LogoFull() {
  return (
    <div className="flex flex-col items-center gap-3">
      {brand.logoUrl ? (
        <img src={brand.logoUrl} alt="" className="size-24 object-contain" />
      ) : (
        <span aria-hidden="true" className="inline-flex size-20 items-center justify-center rounded-lg bg-primary font-heading text-4xl leading-none font-bold text-white">
          {brandInitial()}
        </span>
      )}
      <span className="font-heading text-title">{brand.name}</span>
    </div>
  )
}
