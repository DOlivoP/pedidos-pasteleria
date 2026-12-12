import { PricesForm } from '../components/PricesForm'
import { ListSkeleton, LoadError } from '../components/states'
import { BackHeader } from '../components/ui'
import { usePrices } from '../store/context'

/*
  Pantalla para que la pastelería configure sus precios. Todo el equipo la ve;
  solo la dueña la cambia (la API responde 403 al resto).
*/
export function PricesScreen() {
  const { status, retry, priceList } = usePrices()

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Lista de precios" fallback="/ajustes" />
      {status === 'loading' || (status === 'ready' && !priceList) ? (
        <div className="p-4">
          <ListSkeleton label="Cargando la lista de precios…" />
        </div>
      ) : status === 'error' || !priceList ? (
        <div className="p-4">
          <LoadError onRetry={retry} />
        </div>
      ) : (
        <PricesForm initial={priceList} />
      )}
    </div>
  )
}

