import { HelpButton, HelpNote } from '../components/Help'
import { ForwardIcon, ImageIcon, PlusIcon, StoreIcon } from '../components/icons'
import { Link } from '../components/Link'
import { StoredPhoto } from '../components/photos'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { BackHeader } from '../components/ui'
import { useCatalog, useProducts, useSession } from '../store/context'
import type { Product } from '../types/product'
import { priceLabel } from '../utils/linePrice'
import { useHelp } from '../utils/useHelp'

/** Ajustes > Productos: lo que vende la pastelería, por categoría, con su precio y su catálogo. */
export function ProductsScreen() {
  const { status, retry, products } = useProducts()
  const { models } = useCatalog()
  const isOwner = useSession().user?.role === 'owner'
  const help = useHelp('products')

  const addLink = (
    <Link to="/ajustes/productos/nuevo" className="inline-flex h-12 shrink-0 items-center gap-1 px-3 text-label text-primary-ink no-underline">
      <PlusIcon size={18} strokeWidth={2.5} />
      Agregar
    </Link>
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader
        title="Productos"
        fallback="/ajustes"
        action={
          <>
            <HelpButton open={help.open} onOpen={help.reopen} />
            {isOwner && products.length > 0 && addLink}
          </>
        }
      />
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        <HelpNote open={help.open} onClose={help.close}>
          Lo que vendes, con sus precios y las fotos de lo que ya has hecho. {isOwner ? 'Con tus productos dados de alta, el precio de cada pedido se calcula solo.' : 'Solo un admin los cambia.'}
        </HelpNote>
        {status === 'loading' ? (
          <ListSkeleton label="Cargando los productos…" />
        ) : status === 'error' ? (
          <LoadError onRetry={retry} title="No pudimos cargar los productos" message="Puede ser el internet. Tus productos están guardados, no se perdió nada." />
        ) : products.length === 0 ? (
          <StateMessage
            icon={<StoreIcon size={28} />}
            title="Todavía no tienes productos"
            action={
              isOwner && (
                <Link to="/ajustes/productos/nuevo" className="font-bold text-primary-ink">
                  Agregar tu primer producto
                </Link>
              )
            }
          >
            {isOwner ? 'Empieza por lo que más vendes. Con tus productos dados de alta, el precio de cada pedido se calcula solo.' : 'Cuando un admin los dé de alta, aparecen aquí.'}
          </StateMessage>
        ) : (
          byCategory(products).map(([category, list]) => (
            <section key={category} className="flex flex-col gap-2">
              <h2 className="text-label text-ink-muted">{category}</h2>
              <ul className="overflow-hidden rounded-lg border border-line bg-surface">
                {list.map((product) => (
                  <li key={product.id} className="border-b border-line last:border-b-0">
                    <ProductRow product={product} modelCount={models.filter((m) => m.productId === product.id).length} />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </main>
    </div>
  )
}

function ProductRow({ product, modelCount }: { product: Product; modelCount: number }) {
  const details = [priceLabel(product), modelCount > 0 ? `${modelCount} en catálogo` : ''].filter(Boolean).join(' · ')
  return (
    <Link to={`/ajustes/productos/${encodeURIComponent(product.id)}`} className="flex items-center gap-3 py-2 pr-3 pl-3 text-ink no-underline">
      {product.photoId ? (
        <StoredPhoto id={product.photoId} alt="" className="size-14 shrink-0 rounded-md" />
      ) : (
        <span className="inline-flex size-14 shrink-0 items-center justify-center rounded-md bg-muted text-ink-muted" aria-hidden="true">
          <ImageIcon size={22} />
        </span>
      )}
      <div className="min-w-0 grow">
        <div className="truncate font-bold">{product.name}</div>
        <div className="text-label font-normal text-ink-muted">{details}</div>
        {!product.visible && <span className="mt-1 inline-block rounded-sm bg-muted px-1.5 py-0.5 text-caption font-bold text-ink-muted">Oculto en tu link</span>}
      </div>
      <ForwardIcon size={20} className="shrink-0 text-ink-muted" />
    </Link>
  )
}

/** Los productos por categoría, en el orden en que aparece cada una. Los que no tienen van al final. */
function byCategory(products: Product[]): [string, Product[]][] {
  const groups = new Map<string, Product[]>()
  for (const product of products) {
    const category = product.category || ''
    groups.set(category, [...(groups.get(category) ?? []), product])
  }
  const named = [...groups].filter(([category]) => category)
  const others = groups.get('')
  return others ? [...named, [named.length > 0 ? 'Otros' : 'Tus productos', others]] : named
}
