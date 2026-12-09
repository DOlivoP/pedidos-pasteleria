import { brand, brandInitial } from '../config/brand'

/** El logo dentro de un círculo, para el encabezado. Sin logo, muestra la inicial. */
export function LogoBadge() {
  return (
    <span className="inline-flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-pill border-[1.5px] border-borde bg-superficie">
      {brand.logoUrl ? (
        <img src={brand.logoUrl} alt={brand.name} className="size-10 object-contain" />
      ) : (
        <span role="img" aria-label={brand.name} className="font-titulos text-[22px] leading-none font-semibold text-tinta">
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
        <span aria-hidden="true" className="inline-flex size-24 items-center justify-center rounded-pill border-[1.5px] border-borde bg-superficie font-titulos text-5xl leading-none font-semibold text-tinta">
          {brandInitial()}
        </span>
      )}
      <span className="font-titulos text-titulo-pantalla">{brand.name}</span>
    </div>
  )
}
