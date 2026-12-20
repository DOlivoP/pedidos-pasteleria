import { useEffect, useState, type ReactNode } from 'react'
import { AlertIcon } from '../components/icons'
import { applyBrand } from '../config/applyBrand'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { errorMessage, ServiceError } from '../services/errors'
import * as photosService from '../services/photosService'
import * as requestsService from '../services/requestsService'
import type { Product } from '../types/product'
import type { OrderRequestInput, PublicShop } from '../types/request'
import { combineDateTime } from '../utils/dates'
import { newLinesToInput } from '../utils/orderLines'
import { useBrand } from '../store/context'
import { emptyDetails, estimate, requestModel, type CartLine, type Details } from './public/cart'
import { DetailsView } from './public/DetailsView'
import { ProductView } from './public/ProductView'
import { SentView, type SentSummary } from './public/SentView'
import { ShopHome } from './public/ShopHome'

/*
  El link que abre el cliente desde la pastelería (#/p/<slug>). No pide sesión.
  Va de la tienda a un producto, de ahí a la fecha y sus datos, y manda una solicitud:
  la pastelería la revisa y la confirma por WhatsApp antes de que sea un pedido.
  Habla de "tú" con el cliente; el resto de la app le habla al equipo.
*/

type Load = { status: 'loading' } | { status: 'ready'; shop: PublicShop } | { status: 'not-found' } | { status: 'error' }

export function PublicOrderScreen({ slug }: { slug: string }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    requestsService.getPublicShop(slug).then(
      (shop) => !cancelled && setLoad({ status: 'ready', shop }),
      (error) => {
        if (cancelled) return
        setLoad({ status: error instanceof ServiceError && error.code === 'not-found' ? 'not-found' : 'error' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [slug, attempt])

  if (load.status === 'ready') return <PublicShopView shop={load.shop} />

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col gap-4 p-4 pt-8">
      {load.status === 'loading' && <ListSkeleton label="Cargando…" />}
      {load.status === 'error' && (
        <LoadError
          title="No pudimos cargar la página"
          onRetry={() => {
            setLoad({ status: 'loading' })
            setAttempt((n) => n + 1)
          }}
        />
      )}
      {load.status === 'not-found' && (
        <StateMessage icon={<AlertIcon size={28} />} title="No encontramos esta pastelería">
          Revisa que el link esté completo o pídele uno nuevo a la pastelería.
        </StateMessage>
      )}
    </div>
  )
}

/**
 * El link se pinta con la paleta de su pastelería. Al salir regresa el de la app, por si alguien
 * del equipo abrió el link desde su propio celular.
 */
function usePublicBrand(shop: PublicShop) {
  const app = useBrand().brand
  useEffect(() => {
    applyBrand(shop)
    document.title = shop.name
    return () => {
      applyBrand(app)
      document.title = `${app.name} · Pedidos`
    }
  }, [shop, app])
}

type View = { name: 'home' } | { name: 'product'; product: Product; editing?: CartLine } | { name: 'details' } | { name: 'sent'; sent: SentSummary }

/** Guarda el pedido del cliente mientras va y viene entre la tienda, los productos y sus datos. */
function PublicShopView({ shop }: { shop: PublicShop }) {
  usePublicBrand(shop)
  const [view, setView] = useState<View>({ name: 'home' })
  const [cart, setCart] = useState<CartLine[]>([])
  const [details, setDetails] = useState<Details>(emptyDetails)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')

  useEffect(() => {
    // Cada vista empieza arriba, como una página nueva.
    document.querySelector('main')?.scrollTo({ top: 0 })
  }, [view])

  function saveLine(line: CartLine) {
    setCart((c) => (c.some((l) => l.key === line.key) ? c.map((l) => (l.key === line.key ? line : l)) : [...c, line]))
    setSendError('')
    setView({ name: 'details' })
  }

  async function send() {
    const deliveryAt = combineDateTime(details.day, details.time)
    if (sending || !deliveryAt) return
    const { modelId, design } = requestModel(shop, cart, details.design)
    const input: OrderRequestInput = {
      customer: { name: details.name, phone: details.phone },
      lines: newLinesToInput(cart),
      design,
      deliveryAt,
      delivery: details.method === 'delivery' ? { method: 'delivery', address: details.address.trim() } : { method: 'pickup' },
      modelId,
    }
    setSending(true)
    setSendError('')
    try {
      // La foto va primero porque la solicitud guarda su id. Si la solicitud falla, la foto queda
      // sin usar y el servidor la borra en la limpieza de la noche.
      if (details.photo) input.referencePhotoId = await photosService.uploadPublicPhoto(shop.slug, details.photo)
      await requestsService.submitRequest(shop.slug, input)
      setView({
        name: 'sent',
        sent: { phone: details.phone.trim(), deliveryAt, method: details.method, lines: cart, estimate: estimate(shop, cart, details.method) },
      })
    } catch (error) {
      setSendError(errorMessage(error, 'No pudimos mandar tu solicitud. Revisa tu internet e intenta otra vez.'))
    } finally {
      setSending(false)
    }
  }

  if (view.name === 'product') {
    return (
      <Narrow>
        <ProductView
          key={view.editing?.key ?? view.product.id}
          shop={shop}
          product={view.product}
          editing={view.editing}
          onSave={saveLine}
          onBack={() => setView(view.editing ? { name: 'details' } : { name: 'home' })}
        />
      </Narrow>
    )
  }
  if (view.name === 'details') {
    return (
      <Narrow>
        <DetailsView
          shop={shop}
          cart={cart}
          details={details}
          onChange={(next) => {
            setDetails(next)
            setSendError('')
          }}
          onEditLine={(line) => {
            const product = shop.products.find((p) => p.id === line.productId)
            if (product) setView({ name: 'product', product, editing: line })
          }}
          onRemoveLine={(key) => setCart((c) => c.filter((l) => l.key !== key))}
          onAddMore={() => setView({ name: 'home' })}
          onBack={() => setView({ name: 'home' })}
          onSend={() => void send()}
          sending={sending}
          sendError={sendError}
        />
      </Narrow>
    )
  }
  if (view.name === 'sent') {
    return (
      <Narrow>
        <SentView
          shop={shop}
          sent={view.sent}
          onMore={() => {
            // Para otra solicitud se queda con su nombre y su WhatsApp.
            setCart([])
            setDetails({ ...emptyDetails(), name: details.name, phone: details.phone })
            setView({ name: 'home' })
          }}
        />
      </Narrow>
    )
  }
  return <ShopHome shop={shop} cart={cart} onOpen={(product) => setView({ name: 'product', product })} onContinue={() => setView({ name: 'details' })} />
}

/** En computadora la tienda usa todo el ancho, pero un producto y los datos del pedido se leen mejor en una columna. */
function Narrow({ children }: { children: ReactNode }) {
  return <div className="mx-auto h-full max-w-2xl">{children}</div>
}
