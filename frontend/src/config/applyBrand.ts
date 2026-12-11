import { brand, type Brand } from './brand'

/**
 * Pone el color de la marca en la variable CSS de la página. Los demás tonos (al pasar el dedo,
 * fondos suaves) salen de esa variable con color-mix en index.css.
 * Se llama al arrancar, cuando llega la marca de la API y en el link público con la marca de
 * esa pastelería.
 */
export function applyBrand(value: Pick<Brand, 'primaryColor'> = brand, root: HTMLElement = document.documentElement): void {
  root.style.setProperty('--brand-primary', value.primaryColor)
}
