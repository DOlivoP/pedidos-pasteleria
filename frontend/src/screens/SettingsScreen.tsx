import { useEffect, useState } from 'react'
import { CopyIcon, ForwardIcon, ShareIcon } from '../components/icons'
import { Link } from '../components/Link'
import { BackHeader, Card } from '../components/ui'
import { getMyShop, type Shop } from '../services/shopService'
import { useSession } from '../store/context'

/** Ajustes: la cuenta, el link para clientes, la marca, la lista de precios, el equipo y cerrar sesión. */
export function SettingsScreen() {
  const { user, logout } = useSession()
  const isOwner = user?.role === 'owner'
  // Personalizar es solo de la dueña. Los precios y el equipo los ve todo el equipo, aunque solo ella los cambia.
  const links = [
    ...(isOwner ? [{ to: '/ajustes/marca', title: 'Personalizar', description: 'Nombre, logo, color y link de tu pastelería' }] : []),
    { to: '/ajustes/precios', title: 'Lista de precios', description: isOwner ? 'Lo que usa el precio sugerido de cada pedido' : 'Solo la dueña la cambia' },
    { to: '/ajustes/catalogo', title: 'Catálogo', description: 'Fotos de tus pasteles para que los clientes escojan' },
    { to: '/ajustes/equipo', title: 'Equipo', description: isOwner ? 'Quién trabaja contigo y qué puede hacer' : 'Quién trabaja en la pastelería' },
  ]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Ajustes" />
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6">
        <Card>
          <div className="text-caption text-ink-muted">Entraste como</div>
          <div className="text-section">{user?.name}</div>
          <div className="text-caption text-ink-muted">{isOwner ? 'Dueña' : 'Equipo'}</div>
        </Card>

        <ShareLinkCard />

        <nav aria-label="Ajustes de la pastelería" className="overflow-hidden rounded-lg border border-line bg-surface">
          {links.map((link, index) => (
            <Link
              key={link.to}
              to={link.to}
              className={`flex min-h-16 items-center gap-3 px-4 py-3 text-ink no-underline ${index > 0 ? 'border-t border-line' : ''}`}
            >
              <div className="grow">
                <div className="font-bold">{link.title}</div>
                <div className="text-caption text-ink-muted">{link.description}</div>
              </div>
              <ForwardIcon size={20} className="text-ink-muted" />
            </Link>
          ))}
        </nav>

        <button type="button" onClick={logout} className="h-12 rounded-md border-[1.5px] border-line-strong bg-surface font-bold text-unpaid">
          Cerrar sesión
        </button>
      </main>
    </div>
  )
}

/**
 * El link que la pastelería pega en su WhatsApp, Facebook o Instagram.
 * TODO backend: con un dominio propio sería algo como pedidos.app/mi-pasteleria.
 */
function ShareLinkCard() {
  const [shop, setShop] = useState<Shop>()
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)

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
  }, [])

  if (!shop) {
    return (
      <Card>
        <div className="font-bold">Link para clientes</div>
        <div className="text-caption text-ink-muted" role={failed ? 'alert' : undefined}>
          {failed ? 'No pudimos cargar tu link. Revisa tu conexión y vuelve a abrir Ajustes.' : 'Cargando tu link…'}
        </div>
      </Card>
    )
  }
  return <ShareLink shop={shop} copied={copied} onCopied={setCopied} />
}

function ShareLink({ shop, copied, onCopied: setCopied }: { shop: Shop; copied: boolean; onCopied: (copied: boolean) => void }) {
  const url = `${window.location.origin}${window.location.pathname}#/p/${shop.slug}`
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

  const buttonClass = 'flex h-11 flex-1 basis-0 items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface text-label text-ink'
  return (
    <Card>
      <div>
        <div className="font-bold">Link para clientes</div>
        <div className="text-caption text-ink-muted">Con este link tus clientes te mandan su pedido. Llega a Solicitudes.</div>
      </div>
      <div className="rounded-md bg-muted px-3 py-2 text-label font-normal break-all">{url}</div>
      <div className="flex gap-2">
        <button type="button" onClick={() => void copy()} className={buttonClass}>
          <CopyIcon size={18} />
          <span aria-live="polite">{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
        {canShare && (
          <button type="button" onClick={() => void navigator.share({ title: shop.name, text: `Haz tu pedido en ${shop.name}`, url }).catch(() => {})} className={buttonClass}>
            <ShareIcon size={18} />
            Compartir
          </button>
        )}
        <a href={url} target="_blank" rel="noreferrer" className={`${buttonClass} no-underline`}>
          Abrir
        </a>
      </div>
    </Card>
  )
}
