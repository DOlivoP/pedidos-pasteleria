import logoIcono from '../assets/logo-icono.svg'
import logoCompleto from '../assets/logo-completo.svg'
import marmol from '../assets/marmol-rosa.jpg'

/** El pastel con flor dentro de un círculo de mármol, para el encabezado. */
export function LogoBadge() {
  return (
    <span
      className="inline-flex size-12 shrink-0 items-center justify-center rounded-pill border-[1.5px] border-dorado bg-cover bg-center"
      style={{ backgroundImage: `url(${marmol})` }}
    >
      <img src={logoIcono} alt="Mi Pastelería" className="size-10" />
    </span>
  )
}

/** El logo con el nombre, para la pantalla de entrada. */
export function LogoFull() {
  return <img src={logoCompleto} alt="Mi Pastelería" width={200} height={191} />
}
