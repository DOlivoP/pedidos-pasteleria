import { brand, type Brand } from './brand'

/**
 * Pone los colores de la marca en las variables CSS de la página.
 * Se llama una vez al arrancar, antes de dibujar la app. Cuando la marca venga
 * del backend, se vuelve a llamar con la marca que regrese la API.
 */
export function applyBrand(value: Brand = brand, root: HTMLElement = document.documentElement): void {
  root.style.setProperty('--brand-primary', value.primaryColor)
}
