import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { applyBrand } from '../config/applyBrand'
import { cacheBrand, getMyShop, readCachedBrand } from '../services/shopService'
import { BrandContext, type BrandStore, type CurrentBrand } from './context'

/**
 * La marca de la pastelería para toda la app. Arranca con la última que vio este dispositivo y
 * se actualiza con la de la API al entrar a la cuenta. Cada cambio pinta el color y el título.
 */
export function BrandProvider({ children }: { children: ReactNode }) {
  const [brand, setBrand] = useState<CurrentBrand>(readCachedBrand)

  useEffect(() => {
    applyBrand(brand)
    document.title = `${brand.name} · Pedidos`
    cacheBrand(brand)
  }, [brand])

  const refresh = useCallback(() => {
    getMyShop().then(
      (shop) => setBrand({ name: shop.name, primaryColor: shop.primaryColor, logoPhotoId: shop.logoPhotoId }),
      // Sin la marca nueva la app sigue funcionando con la guardada; no vale la pena interrumpir.
      (error) => console.error('No se pudo cargar la marca', error),
    )
  }, [])

  const store = useMemo<BrandStore>(() => ({ brand, setBrand, refresh }), [brand, refresh])
  return <BrandContext.Provider value={store}>{children}</BrandContext.Provider>
}
