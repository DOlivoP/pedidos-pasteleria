import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { applyBrand } from '../config/applyBrand'
import { cacheBrand, getMyShop, neutralBrand, readCachedBrand } from '../services/shopService'
import { BrandContext, type BrandStore, type CurrentBrand, type SetupStatus } from './context'

/**
 * La marca de la pastelería para toda la app. Arranca con la última que vio este dispositivo y
 * se actualiza con la de la API al entrar a la cuenta. Cada cambio pinta la paleta y el título.
 * Con la misma petición se sabe si falta la configuración inicial y cuánto cuesta el envío.
 */
export function BrandProvider({ children }: { children: ReactNode }) {
  const [brand, setBrand] = useState<CurrentBrand>(readCachedBrand)
  const [setup, setSetup] = useState<SetupStatus>('unknown')
  const [deliveryFee, setDeliveryFee] = useState<number>()

  useEffect(() => {
    applyBrand(brand)
    document.title = `${brand.name} · Pedidos`
    cacheBrand(brand)
  }, [brand])

  const refresh = useCallback(() => {
    setSetup('unknown')
    getMyShop().then(
      (shop) => {
        setBrand({ name: shop.name, palette: shop.palette, logoPhotoId: shop.logoPhotoId })
        setSetup(shop.setupCompleted ? 'done' : 'pending')
        setDeliveryFee(shop.deliveryFee)
      },
      (error) => {
        // Sin la marca nueva la app sigue funcionando con la guardada; no vale la pena interrumpir.
        console.error('No se pudo cargar la marca', error)
        setSetup('done')
      },
    )
  }, [])

  const finishSetup = useCallback(() => setSetup('done'), [])
  const forgetBrand = useCallback(() => setBrand(neutralBrand()), [])

  const store = useMemo<BrandStore>(
    () => ({ brand, setBrand, refresh, forgetBrand, setup, finishSetup, deliveryFee, setDeliveryFee }),
    [brand, refresh, forgetBrand, setup, finishSetup, deliveryFee],
  )
  return <BrandContext.Provider value={store}>{children}</BrandContext.Provider>
}
