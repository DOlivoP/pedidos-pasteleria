/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Dónde está la API, por ejemplo "/api". Si no existe, la app usa los datos de ejemplo
   * guardados en el navegador (modo muestra).
   */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
