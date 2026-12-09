import { ArrowDownIcon, ArrowUpIcon, ImageIcon, PlusIcon } from '../components/icons'
import { Link } from '../components/Link'
import { StoredPhoto } from '../components/photos'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { BackHeader } from '../components/ui'
import { useCatalog, usePrices } from '../store/context'
import { formatPrice } from '../utils/payments'
import { quoteOrder } from '../utils/quote'

/** Ajustes → Catálogo: los modelos que ven los clientes en el link. */
export function CatalogScreen() {
  const { status, retry, models, move } = useCatalog()
  const { priceList } = usePrices()

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader
        title="Catálogo"
        fallback="/ajustes"
        action={
          models.length > 0 && (
            <Link to="/ajustes/catalogo/nuevo" className="inline-flex h-12 shrink-0 items-center gap-1 px-3 text-label text-primary-ink no-underline">
              <PlusIcon size={18} strokeWidth={2.5} />
              Agregar
            </Link>
          )
        }
      />
      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        {status === 'loading' ? (
          <ListSkeleton label="Cargando el catálogo…" />
        ) : status === 'error' ? (
          <LoadError onRetry={retry} />
        ) : models.length === 0 ? (
          <StateMessage
            icon={<ImageIcon size={28} />}
            title="Tu catálogo está vacío"
            action={
              <Link to="/ajustes/catalogo/nuevo" className="font-bold text-primary-ink">
                Agregar el primer modelo
              </Link>
            }
          >
            Sube fotos de pasteles que ya hiciste. Tus clientes los ven en el link y piden uno así con un toque.
          </StateMessage>
        ) : (
          <>
            <p className="text-caption text-ink-muted">Se muestran en el link en este orden. Usa las flechas para moverlos.</p>
            <ul className="overflow-hidden rounded-lg border border-line bg-surface">
              {models.map((model, i) => (
                <li key={model.id} className="flex items-center gap-1 border-b border-line pr-1 last:border-b-0">
                  <Link to={`/ajustes/catalogo/${encodeURIComponent(model.id)}`} className="flex min-w-0 grow items-center gap-3 py-2 pl-3 text-ink no-underline">
                    <StoredPhoto id={model.photoId} alt="" className="size-16 shrink-0 rounded-md" />
                    <div className="min-w-0">
                      <div className="truncate font-bold">{model.name}</div>
                      <div className="text-label font-normal text-ink-muted">
                        {priceList ? formatPrice(quoteOrder({ ...model, delivery: { method: 'pickup' } }, priceList).total) : '…'}
                        {!model.visible && <span className="ml-2 rounded-sm bg-muted px-1.5 py-0.5 text-caption font-bold text-ink-muted">Oculto</span>}
                      </div>
                    </div>
                  </Link>
                  <button
                    type="button"
                    aria-label={`Subir ${model.name}`}
                    disabled={i === 0}
                    onClick={() => void move(model.id, -1)}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted disabled:opacity-30"
                  >
                    <ArrowUpIcon size={20} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Bajar ${model.name}`}
                    disabled={i === models.length - 1}
                    onClick={() => void move(model.id, 1)}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted disabled:opacity-30"
                  >
                    <ArrowDownIcon size={20} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  )
}
