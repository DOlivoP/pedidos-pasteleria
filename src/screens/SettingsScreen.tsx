import { ForwardIcon } from '../components/icons'
import { Link } from '../components/Link'
import { BackHeader, Card } from '../components/ui'
import { useSession } from '../store/context'

/** Ajustes: la cuenta, la lista de precios y cerrar sesión. */
export function SettingsScreen() {
  const { user, logout } = useSession()

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Ajustes" />
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6">
        <Card>
          <div className="text-caption text-ink-muted">Entraste como</div>
          <div className="text-section">{user?.name}</div>
        </Card>

        <nav aria-label="Ajustes de la pastelería" className="overflow-hidden rounded-lg border border-line bg-surface">
          <Link to="/ajustes/precios" className="flex min-h-16 items-center gap-3 px-4 py-3 text-ink no-underline">
            <div className="grow">
              <div className="font-bold">Lista de precios</div>
              <div className="text-caption text-ink-muted">Lo que usa el precio sugerido de cada pedido</div>
            </div>
            <ForwardIcon size={20} className="text-ink-muted" />
          </Link>
        </nav>

        <button type="button" onClick={logout} className="h-12 rounded-md border-[1.5px] border-line-strong bg-surface font-bold text-unpaid">
          Cerrar sesión
        </button>
      </main>
    </div>
  )
}
