import { useEffect, useState } from 'react'
import { BrandForm } from '../components/BrandForm'
import { ListSkeleton, LoadError } from '../components/states'
import { BackHeader } from '../components/ui'
import { getMyShop, type Shop } from '../services/shopService'
import { goBack } from '../router'
import { useOrders } from '../store/context'

/** Personalizar: el nombre, el link, la paleta y el logo de la pastelería. */
export function BrandScreen() {
  const { showSuccess } = useOrders()
  const [shop, setShop] = useState<Shop>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    getMyShop().then(
      (found) => !cancelled && setShop(found),
      (error) => {
        console.error('No se pudo cargar la pastelería', error)
        if (!cancelled) setFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Personalizar" fallback="/ajustes" />
      {shop ? (
        <BrandForm
          shop={shop}
          submitLabel="Guardar cambios"
          onSaved={() => {
            showSuccess('Cambios guardados')
            goBack('/ajustes')
          }}
        />
      ) : (
        <div className="p-4">
          {failed ? (
            <LoadError
              title="No pudimos cargar tu pastelería"
              onRetry={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}
            />
          ) : (
            <ListSkeleton label="Cargando tu pastelería…" />
          )}
        </div>
      )}
    </div>
  )
}

