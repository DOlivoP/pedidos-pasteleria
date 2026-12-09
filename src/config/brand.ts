/*
  La marca de la pastelería: nombre, logo, colores y textos.
  Todo lo que cambia de una pastelería a otra sale de aquí, y la
  personalización de la última etapa se va a construir a partir de este archivo.
  Por ahora tiene valores neutrales. Este archivo también lo leen vite.config.ts
  (para el manifest de la PWA) y index.html, así que no debe importar nada de React.
*/

export type Brand = {
  /** Nombre completo, por ejemplo en la pantalla de entrada. */
  name: string
  /** Nombre corto para el ícono instalado en el celular (12 letras o menos). */
  shortName: string
  /** Para el título de la pestaña y la descripción en buscadores. */
  description: string
  /**
   * Logo de la pastelería. Si no hay, se dibuja un círculo con la inicial del nombre.
   * TODO backend: la pastelería sube su logo en la etapa de personalización.
   */
  logoUrl: string | null
  /** Color de la barra del navegador y del fondo al abrir la app instalada. */
  themeColor: string
}

export const brand: Brand = {
  name: 'Mi Pastelería',
  shortName: 'Pedidos',
  description: 'Los pedidos de la pastelería: hoy, calendario y cobros.',
  logoUrl: null,
  themeColor: '#fbe3e0',
}

/** La primera letra del nombre, para el logo de respaldo. */
export function brandInitial(name: string = brand.name): string {
  return name.trim().charAt(0).toLocaleUpperCase('es-MX') || '?'
}
