import type { ReactNode } from 'react'
import { HelpButton, HelpNote } from '../components/Help'
import { BackIcon, ImageIcon, PlusIcon, StoreIcon } from '../components/icons'
import { Link } from '../components/Link'
import { StoredPhoto } from '../components/photos'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { useCatalog, useProducts, useSession } from '../store/context'
import { PaneContext } from '../store/pane'
import type { Product } from '../types/product'
import { priceLabel } from '../utils/linePrice'
import { useHelp } from '../utils/useHelp'
import { ProductFormScreen } from './ProductFormScreen'
import { byCategory } from '../utils/productGroups'

/**
 * Productos en computadora: la lista por categoría a la izquierda y, a la derecha, el producto
 * elegido con su formulario, sus opciones y su catálogo. `children` es lo que manda la ruta
 * (un producto, uno nuevo o un modelo); sin nada, se abre el primer producto.
 * En el celular son ProductsScreen y las pantallas de cada producto.
 */
export function ProductsDeskScreen({ selectedId, children }: { selectedId?: string; children?: ReactNode }) {
  const { status, retry, products } = useProducts()
  const { models } = useCatalog()
  const isOwner = useSession().user?.role === 'owner'
  const help = useHelp('products')
  const first = byCategory(products)[0]?.[1][0]
  const activeId = selectedId ?? (children ? undefined : first?.id)

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-8 pt-5 pb-6">
      <header className="flex shrink-0 items-center gap-2">
        <Link to="/ajustes" aria-label="Volver a Ajustes" className="-ml-2.5 inline-flex size-11 items-center justify-center rounded-md text-ink hover:bg-muted">
          <BackIcon />
        </Link>
        <h1 className="flex-1 font-heading text-[30px] leading-[38px] font-bold">Productos</h1>
        <HelpButton open={help.open} onOpen={help.reopen} />
        {isOwner && (
          <Link to="/ajustes/productos/nuevo" className="ml-2 inline-flex h-12 items-center gap-2 rounded-md bg-primary px-5 font-bold text-white no-underline hover:bg-primary-hover">
            <PlusIcon size={20} strokeWidth={2.5} />
            Agregar producto
          </Link>
        )}
      </header>

      {help.open && (
        <div className="shrink-0">
          <HelpNote open={help.open} onClose={help.close}>
            Lo que vendes, con sus precios y las fotos de lo que ya has hecho. {isOwner ? 'Con tus productos dados de alta, el precio de cada pedido se calcula solo.' : 'Solo un admin los cambia.'}
          </HelpNote>
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-5">
        <section aria-label="Tus productos" className="flex w-[312px] shrink-0 flex-col gap-3 overflow-y-auto rounded-lg border border-line bg-surface p-3">
          {status === 'loading' ? (
            <ListSkeleton label="Cargando los productos…" />
          ) : status === 'error' ? (
            <LoadError onRetry={retry} title="No pudimos cargar los productos" message="Puede ser el internet. Tus productos están guardados, no se perdió nada." />
          ) : products.length === 0 ? (
            <p className="px-3 py-6 text-center text-ink-muted">Todavía no tienes productos.</p>
          ) : (
            byCategory(products).map(([category, list]) => (
              <div key={category} className="flex flex-col gap-0.5">
                <h2 className="px-3 py-1 text-caption font-bold text-ink-muted">{category}</h2>
                <ul className="flex flex-col gap-0.5">
                  {list.map((product) => (
                    <li key={product.id}>
                      <ProductItem product={product} modelCount={models.filter((m) => m.productId === product.id).length} selected={product.id === activeId} />
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>

        <section aria-label="Producto elegido" className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-surface">
          <PaneContext.Provider value={true}>
            {children ??
              (first ? (
                <ProductFormScreen key={first.id} id={first.id} />
              ) : (
                status === 'ready' && (
                  <StateMessage
                    icon={<StoreIcon size={28} />}
                    title="Todavía no tienes productos"
                    className="m-auto border-0"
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
                )
              ))}
          </PaneContext.Provider>
        </section>
      </div>
    </div>
  )
}

function ProductItem({ product, modelCount, selected }: { product: Product; modelCount: number; selected: boolean }) {
  const details = [priceLabel(product), modelCount > 0 ? `${modelCount} en catálogo` : ''].filter(Boolean).join(' · ')
  return (
    <Link
      to={`/ajustes/productos/${encodeURIComponent(product.id)}`}
      aria-current={selected ? 'true' : undefined}
      className={`flex items-center gap-3 rounded-md border-[1.5px] p-2 text-ink no-underline ${selected ? 'border-primary bg-primary-soft' : 'border-transparent hover:bg-canvas'}`}
    >
      {product.photoId ? (
        <StoredPhoto id={product.photoId} alt="" className="size-12 shrink-0 rounded-md" />
      ) : (
        <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-md bg-muted text-ink-muted" aria-hidden="true">
          <ImageIcon size={20} />
        </span>
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-bold">{product.name}</span>
        <span className="truncate text-caption text-ink-muted">{details}</span>
        {!product.visible && <span className="text-caption font-bold text-ink-muted">Oculto en tu link</span>}
      </span>
    </Link>
  )
}
