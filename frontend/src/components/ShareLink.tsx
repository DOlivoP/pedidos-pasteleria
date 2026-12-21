import { useState, type ReactNode } from 'react'
import type { Shop } from '../services/shopService'
import { DEMO_QUERY, isDemo } from '../services/demo'
import { ChatIcon, CopyIcon, ShareIcon } from './icons'
import { Card } from './ui'

/**
 * La dirección del formulario para clientes de una pastelería.
 * TODO backend: con un dominio propio sería algo como pedidos.app/mi-pasteleria.
 */
function shopLink(slug: string): string {
  return `${window.location.origin}${window.location.pathname}${isDemo() ? DEMO_QUERY : ''}#/p/${slug}`
}

/**
 * El link que la pastelería pega en su WhatsApp, Facebook o Instagram, con botones para copiarlo,
 * compartirlo y abrirlo. Con inSetup se quitan el título y la explicación, que ya están en la pantalla,
 * y se agrega un botón para mandarlo por WhatsApp. `children` va al final de la tarjeta, como el costo
 * de envío en Ajustes.
 */
export function ShareLink({ shop, inSetup = false, children }: { shop: Shop; inSetup?: boolean; children?: ReactNode }) {
  const [copied, setCopied] = useState(false)
  const url = shopLink(shop.slug)
  const message = `Haz tu pedido en ${shop.name}`
  const canShare = typeof navigator.share === 'function'

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      // Sin permiso para el portapapeles: el link queda a la vista para copiarlo a mano.
      window.prompt('Copia el link:', url)
    }
  }

  const buttonClass = 'flex h-11 flex-auto items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface text-label text-ink'
  return (
    <Card>
      {!inSetup && (
        <div>
          <div className="font-bold">Link para clientes</div>
          <div className="text-caption text-ink-muted">Tus clientes hacen su pedido con este link y te llega a Solicitudes.</div>
        </div>
      )}
      <div className="rounded-md bg-muted px-3 py-2 text-label font-normal break-all">{url}</div>
      <div className="flex gap-2">
        <button type="button" onClick={() => void copy()} className={buttonClass}>
          <CopyIcon size={18} />
          <span aria-live="polite">{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
        {canShare && (
          <button type="button" onClick={() => void navigator.share({ title: shop.name, text: message, url }).catch(() => {})} className={buttonClass}>
            <ShareIcon size={18} />
            Compartir
          </button>
        )}
        <a href={url} target="_blank" rel="noreferrer" className={`${buttonClass} no-underline`}>
          Ver mi link
        </a>
      </div>
      {inSetup && (
        // Sin número, WhatsApp deja escoger a quién mandarlo.
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${message}: ${url}`)}`}
          target="_blank"
          rel="noreferrer"
          className="flex h-11 items-center justify-center gap-2 rounded-md bg-primary text-label font-bold text-white no-underline"
        >
          <ChatIcon size={18} />
          Mandar por WhatsApp
        </a>
      )}
      {children}
    </Card>
  )
}
