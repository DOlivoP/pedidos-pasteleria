import { useEffect, useState } from 'react'
import { getPhotoUrl } from '../services/photosService'

export type PhotoUrlState = { status: 'loading' } | { status: 'ready'; url: string } | { status: 'error' }

/**
 * La dirección para mostrar una foto guardada. Libera la memoria al dejar de usarla.
 * isPublic: la foto se ve en el link de clientes y se pide sin sesión.
 */
export function usePhotoUrl(id: string | undefined, isPublic = false): PhotoUrlState {
  const [state, setState] = useState<{ id?: string; value: PhotoUrlState }>({ value: { status: 'loading' } })

  useEffect(() => {
    if (!id) return
    let url: string | undefined
    let cancelled = false
    getPhotoUrl(id, { isPublic }).then(
      (result) => {
        url = result
        if (cancelled) URL.revokeObjectURL(result)
        else setState({ id, value: { status: 'ready', url: result } })
      },
      () => !cancelled && setState({ id, value: { status: 'error' } }),
    )
    return () => {
      cancelled = true
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
    }
  }, [id, isPublic])

  // Mientras llega la foto nueva, no se muestra la anterior.
  return state.id === id ? state.value : { status: 'loading' }
}
