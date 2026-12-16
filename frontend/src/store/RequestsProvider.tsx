import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ServiceError } from '../services/errors'
import * as requestsService from '../services/requestsService'
import type { OrderRequest } from '../types/request'
import { arrivalMessage, REQUESTS_POLL_MS } from '../utils/requestArrivals'
import { RequestsContext, useOrders, type LoadStatus, type RequestsStore } from './context'

/*
  La bandeja de solicitudes del link público. Se vuelve a pedir cada minuto mientras la app está
  a la vista, cuando regresa al frente y cuando otra pestaña guarda una solicitud. Así las nuevas
  aparecen solas, con un aviso. Con la API, si nada cambió el servidor responde 304 y la lista no
  viaja otra vez (ver HttpCacheConfig en el backend).
*/
export function RequestsProvider({ children, onUnauthorized }: { children: ReactNode; onUnauthorized: (message: string) => void }) {
  const { showSuccess, showError } = useOrders()
  const [requests, setRequests] = useState<OrderRequest[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [attempt, setAttempt] = useState(0)
  // Los ids de la última carga, para saber cuáles llegaron después. undefined hasta la primera.
  const knownIds = useRef<Set<string>>(undefined)
  // showSuccess cambia cuando cambian los pedidos; con una ref, la carga no se repite por eso.
  const notify = useRef(showSuccess)
  useEffect(() => {
    notify.current = showSuccess
  })

  useEffect(() => {
    let cancelled = false
    requestsService.getRequests().then(
      (list) => {
        if (cancelled) return
        const message = arrivalMessage(knownIds.current, list)
        if (message) notify.current(message)
        knownIds.current = new Set(list.map((r) => r.id))
        setRequests(list)
        setStatus('ready')
      },
      (error) => {
        console.error('No se pudieron cargar las solicitudes', error)
        if (cancelled) return
        if (error instanceof ServiceError && error.code === 'unauthorized') onUnauthorized(error.message)
        else setStatus((current) => (current === 'ready' ? current : 'error'))
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt, onUnauthorized])

  const refresh = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key?.includes('requests')) refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('storage', onStorage)
    // En segundo plano no pregunta: no gasta datos ni mantiene despierto al servidor.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, REQUESTS_POLL_MS)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('storage', onStorage)
      clearInterval(timer)
    }
  }, [refresh])

  const reject = useCallback(
    async (id: string) => {
      try {
        const updated = await requestsService.rejectRequest(id)
        setRequests((list) => list.map((r) => (r.id === id ? updated : r)))
        showSuccess('Solicitud rechazada')
        return updated
      } catch (error) {
        showError(error, 'No pudimos rechazar la solicitud. Intenta otra vez.')
        refresh()
        return undefined
      }
    },
    [showSuccess, showError, refresh],
  )

  const store = useMemo<RequestsStore>(
    () => ({
      status,
      retry: () => {
        setStatus('loading')
        refresh()
      },
      requests,
      newCount: requests.filter((r) => r.status === 'new').length,
      getRequest: (id) => requests.find((r) => r.id === id),
      refresh,
      reject,
    }),
    [status, requests, refresh, reject],
  )

  return <RequestsContext.Provider value={store}>{children}</RequestsContext.Provider>
}
