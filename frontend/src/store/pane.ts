import { createContext, useContext } from 'react'

/**
 * True cuando la pantalla se dibuja en la columna derecha de una pantalla de computadora
 * (lista a la izquierda, lo elegido a la derecha). Ahí la flecha de regresar sobra: la lista
 * sigue a la vista.
 */
export const PaneContext = createContext(false)

export function useInPane(): boolean {
  return useContext(PaneContext)
}
