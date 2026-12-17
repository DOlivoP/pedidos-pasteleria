import { ImageIcon, StoreIcon } from '../../components/icons'
import { LogoBadge } from '../../components/Logo'
import { StoredPhoto } from '../../components/photos'
import { StateMessage } from '../../components/states'
import { PrimaryButton } from '../../components/ui'
import type { Product } from '../../types/product'
import type { PublicShop } from '../../types/request'
import { priceLabel } from '../../utils/linePrice'
import { formatPrice } from '../../utils/payments'
import { estimate, lineProblem, type CartLine } from './cart'

export function ShopHeader({ shop, title }: { shop: PublicShop; title?: string }) {
  return (
    <header className="flex shrink-0 items-center gap-3 px-4 pt-5 pb-2">
      <LogoBadge brand={shop} />
      <div className="min-w-0">
        <h1 className="font-heading text-title">{title ?? shop.name}</h1>
        {title && <div className="text-label font-normal text-ink-muted">{shop.name}</div>}
      </div>
    </header>
  )
}

/** "6 modelos o tu propio diseño", junto a la descripción del producto si tiene. */
function productSummary(product: Product, models: number): string {
  const designs = models === 0 ? '' : `${models} ${models === 1 ? 'modelo' : 'modelos'} o tu propio diseño`
  return [product.description.trim(), designs].filter(Boolean).join(' · ')
}

/** La entrada del link: los productos de la pastelería y, si ya escogió algo, su pedido abajo. */
export function ShopHome({ shop, cart, onOpen, onContinue }: { shop: PublicShop; cart: CartLine[]; onOpen: (product: Product) => void; onContinue: () => void }) {
  const ready = cart.length > 0 && !cart.some((l) => lineProblem(shop, l))
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ShopHeader shop={shop} />
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        {shop.products.length === 0 ? (
          <StateMessage icon={<StoreIcon size={28} />} title="Por ahora no hay productos en línea">
            Escríbele a {shop.name} por WhatsApp para hacer tu pedido.
          </StateMessage>
        ) : (
          <>
            <p className="text-ink-muted">Elige lo que quieres y para cuándo. Te confirmamos el precio por WhatsApp.</p>
            <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-3 lg:gap-4">
              {shop.products.map((product) => {
                const models = shop.catalog.filter((m) => m.productId === product.id)
                const photoId = product.photoId ?? models[0]?.photoId
                const summary = productSummary(product, models.length)
                return (
                  <li key={product.id}>
                    <button type="button" onClick={() => onOpen(product)} className="flex h-full w-full items-center gap-3 rounded-lg border border-line bg-surface p-3 text-left hover:border-line-strong">
                      {photoId ? (
                        <StoredPhoto id={photoId} alt="" className="size-20 shrink-0 rounded-md" isPublic />
                      ) : (
                        <span className="flex size-20 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-ink">
                          <ImageIcon size={28} />
                        </span>
                      )}
                      <span className="min-w-0 grow">
                        <span className="block font-bold">{product.name}</span>
                        <span className="block">{priceLabel(product)}</span>
                        {summary && <span className="block text-label font-normal text-ink-muted">{summary}</span>}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </main>
      {cart.length > 0 && (
        <div className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          <PrimaryButton type="button" onClick={onContinue} className="lg:ml-auto lg:w-auto lg:px-8">
            Ver mi pedido · {cart.length} {cart.length === 1 ? 'producto' : 'productos'}
            {ready && ` · ${formatPrice(estimate(shop, cart, 'pickup'))}`}
          </PrimaryButton>
        </div>
      )}
    </div>
  )
}
