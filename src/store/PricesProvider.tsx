import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as pricesService from '../services/pricesService'
import type { PriceList } from '../types/prices'
import { PricesContext, type LoadStatus, type PricesStore } from './context'

/** Carga la lista de precios una vez y la comparte con el formulario y con Ajustes. */
export function PricesProvider({ children }: { children: ReactNode }) {
  const [priceList, setPriceList] = useState<PriceList>()
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    pricesService.getPriceList().then(
      (list) => {
        if (cancelled) return
        setPriceList(list)
        setStatus('ready')
      },
      (error) => {
        console.error('No se pudieron cargar los precios', error)
        if (!cancelled) setStatus('error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const save = useCallback(async (list: PriceList) => {
    setPriceList(await pricesService.updatePriceList(list))
  }, [])

  const store = useMemo<PricesStore>(
    () => ({
      status,
      retry: () => {
        setStatus('loading')
        setAttempt((n) => n + 1)
      },
      priceList,
      save,
    }),
    [status, priceList, save],
  )

  return <PricesContext.Provider value={store}>{children}</PricesContext.Provider>
}
