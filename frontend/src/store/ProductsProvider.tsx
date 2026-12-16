import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as photosService from '../services/photosService'
import * as productsService from '../services/productsService'
import type { Product } from '../types/product'
import { ProductsContext, useCatalog, useOrders, type LoadStatus, type ProductsStore } from './context'

/** Los productos de la pastelería, para Ajustes > Productos y para calcular precios. */
export function ProductsProvider({ children }: { children: ReactNode }) {
  const { showSuccess, showError } = useOrders()
  const { forgetProduct } = useCatalog()
  const [products, setProducts] = useState<Product[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    productsService.getProducts().then(
      (list) => {
        if (cancelled) return
        setProducts(list)
        setStatus('ready')
      },
      (error) => {
        console.error('No se pudieron cargar los productos', error)
        if (!cancelled) setStatus('error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const save = useCallback<ProductsStore['save']>(
    async (id, fields, photo) => {
      let uploaded: string | undefined
      try {
        // La foto nueva se sube primero; el producto guarda solo su id.
        const photoId = photo === null ? null : photo.kind === 'new' ? (uploaded = await photosService.uploadPhoto(photo.blob)) : photo.id
        const input = { ...fields, photoId }
        const saved = id ? await productsService.updateProduct(id, input) : await productsService.createProduct(input)
        setProducts((list) => (id ? list.map((p) => (p.id === id ? saved : p)) : [...list, saved]))
        showSuccess(id ? 'Producto guardado' : 'Producto agregado')
        return saved
      } catch (error) {
        // Si el producto no se guardó, la foto que se acaba de subir no la usa nadie.
        if (uploaded) void photosService.deletePhoto(uploaded)
        showError(error, 'No pudimos guardar el producto. Intenta otra vez.')
        return undefined
      }
    },
    [showSuccess, showError],
  )

  const remove = useCallback(
    async (id: string) => {
      try {
        await productsService.deleteProduct(id)
        setProducts((list) => list.filter((p) => p.id !== id))
        // El servidor también borró sus modelos.
        forgetProduct(id)
        showSuccess('Producto borrado')
        return true
      } catch (error) {
        showError(error, 'No pudimos borrar el producto. Intenta otra vez.')
        return false
      }
    },
    [showSuccess, showError, forgetProduct],
  )


  const store = useMemo<ProductsStore>(
    () => ({
      status,
      retry: () => {
        setStatus('loading')
        setAttempt((n) => n + 1)
      },
      products,
      getProduct: (id) => products.find((p) => p.id === id),
      save,
      remove,
    }),
    [status, products, save, remove],
  )

  return <ProductsContext.Provider value={store}>{children}</ProductsContext.Provider>
}
