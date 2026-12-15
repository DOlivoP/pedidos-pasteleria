import { useEffect, useState } from 'react'
import { ForwardIcon } from '../components/icons'
import { Link } from '../components/Link'
import { ShareLink } from '../components/ShareLink'
import { BackHeader, Card } from '../components/ui'
import { errorMessage } from '../services/errors'
import { deleteMyShop, getMyShop, type Shop } from '../services/shopService'
import { useSession } from '../store/context'

/** Ajustes: la cuenta, el link para clientes, la marca, la lista de precios, el equipo, la conexión con IA, cerrar sesión y borrar la pastelería. */
export function SettingsScreen() {
  const { user, logout } = useSession()
  const isOwner = user?.role === 'owner'
  // Personalizar y Conectar con IA son solo de la dueña. Los precios y el equipo los ve todo el equipo, aunque solo ella los cambia.
  const links = [
    ...(isOwner ? [{ to: '/ajustes/marca', title: 'Personalizar', description: 'Nombre, logo, colores y link de tu pastelería' }] : []),
    { to: '/ajustes/precios', title: 'Lista de precios', description: isOwner ? 'Lo que usa el precio sugerido de cada pedido' : 'Solo un admin la cambia' },
    { to: '/ajustes/catalogo', title: 'Catálogo', description: 'Fotos de tus pasteles para que los clientes escojan' },
    { to: '/ajustes/equipo', title: 'Equipo', description: isOwner ? 'Quién trabaja contigo y qué puede hacer' : 'Quién trabaja en la pastelería' },
    ...(isOwner ? [{ to: '/ajustes/ia', title: 'Conectar con IA', description: 'Pregúntale a Claude por tus pedidos o pídele que los capture' }] : []),
  ]

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Ajustes" />
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        <Card>
          <div className="text-caption text-ink-muted">Entraste como</div>
          <div className="text-section">{user?.name}</div>
          <div className="text-caption text-ink-muted">{isOwner ? 'Admin' : 'Equipo'}</div>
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

        {isOwner && <DeleteShopCard />}
      </main>
    </div>
  )
}

/** La tarjeta del link para clientes, con sus estados de carga y error. */
function ShareLinkCard() {
  const [shop, setShop] = useState<Shop>()
  const [failed, setFailed] = useState(false)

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
  return <ShareLink shop={shop} />
}

/**
 * Borrar la pastelería, al final de Ajustes y separado de lo demás para no tocarlo por error.
 * Antes de borrar, el navegador pide confirmarlo. Al terminar, la sesión ya no sirve y la app
 * regresa a la pantalla de entrada con un aviso.
 */
function DeleteShopCard() {
  const { expire } = useSession()
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string>()

  async function confirmDelete() {
    if (!window.confirm('¿Borrar tu pastelería? Se borran sus pedidos, fotos, precios, catálogo y equipo, y nadie podrá volver a entrar a ella. No se puede deshacer.')) return
    setDeleting(true)
    setError(undefined)
    try {
      await deleteMyShop()
      expire('Borramos tu pastelería con todos sus datos.')
    } catch (e) {
      console.error('No se pudo borrar la pastelería', e)
      setError(errorMessage(e, 'No pudimos borrar la pastelería. Intenta otra vez.'))
      setDeleting(false)
    }
  }

  return (
    <Card>
      <div className="font-bold">Borrar pastelería</div>
      <div className="text-caption text-ink-muted">Borra para siempre los pedidos, las fotos y el equipo. No se puede deshacer.</div>
      {error && (
        <p role="alert" className="mt-2 text-caption text-unpaid">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void confirmDelete()}
        disabled={deleting}
        className="mt-3 h-12 w-full rounded-md bg-unpaid font-bold text-white disabled:opacity-60"
      >
        {deleting ? 'Borrando…' : 'Borrar pastelería'}
      </button>
    </Card>
  )
}
