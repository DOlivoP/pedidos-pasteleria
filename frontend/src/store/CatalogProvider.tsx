import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as catalogService from '../services/catalogService'
import * as photosService from '../services/photosService'
import type { CatalogModel } from '../types/catalog'
import { CatalogContext, useOrders, type CatalogStore, type LoadStatus } from './context'

/** El catálogo de modelos, para Ajustes > Productos y para pasar fotos de pedidos al catálogo. */
export function CatalogProvider({ children }: { children: ReactNode }) {
  const { showSuccess, showError } = useOrders()
  const [models, setModels] = useState<CatalogModel[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    catalogService.getCatalog().then(
      (list) => {
        if (cancelled) return
        setModels(list)
        setStatus('ready')
      },
      (error) => {
        console.error('No se pudo cargar el catálogo', error)
        if (!cancelled) setStatus('error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const save = useCallback<CatalogStore['save']>(
    async (id, fields, photo) => {
      let uploaded: string | undefined
      try {
        // La foto nueva se sube primero; la de un pedido se copia para que cada quien tenga la suya.
        const photoId =
          photo.kind === 'new' ? (uploaded = await photosService.uploadPhoto(photo.blob)) : photo.copy ? (uploaded = await photosService.copyPhoto(photo.id)) : photo.id
        const input = { ...fields, photoId }
        const saved = id ? await catalogService.updateModel(id, input) : await catalogService.createModel(input)
        setModels((list) => (id ? list.map((m) => (m.id === id ? saved : m)) : [...list, saved]))
        showSuccess(id ? 'Modelo guardado' : 'Modelo agregado al catálogo')
        return saved
      } catch (error) {
        // Si el modelo no se guardó, la foto que se acaba de subir no la usa nadie.
        if (uploaded) void photosService.deletePhoto(uploaded)
        showError(error, 'No pudimos guardar el modelo. Intenta otra vez.')
        return undefined
      }
    },
    [showSuccess, showError],
  )

  const remove = useCallback(
    async (id: string) => {
      try {
        await catalogService.deleteModel(id)
        setModels((list) => list.filter((m) => m.id !== id))
        showSuccess('Modelo borrado')
        return true
      } catch (error) {
        showError(error, 'No pudimos borrar el modelo. Intenta otra vez.')
        return false
      }
    },
    [showSuccess, showError],
  )

  const move = useCallback(
    async (id: string, direction: -1 | 1) => {
      try {
        setModels(await catalogService.moveModel(id, direction))
      } catch (error) {
        showError(error, 'No pudimos cambiar el orden. Intenta otra vez.')
      }
    },
    [showError],
  )

  const store = useMemo<CatalogStore>(
    () => ({
      status,
      retry: () => {
        setStatus('loading')
        setAttempt((n) => n + 1)
      },
      models,
      getModel: (id) => models.find((m) => m.id === id),
      save,
      remove,
      move,
      forgetProduct: (productId) => setModels((list) => list.filter((m) => m.productId !== productId)),
    }),
    [status, models, save, remove, move],
  )

  return <CatalogContext.Provider value={store}>{children}</CatalogContext.Provider>
}
