import { useRoute } from '../router'
import { useBrand, useRequests, useSession } from '../store/context'
import { sectionOf, visibleSections } from '../utils/sections'
import { PlusIcon } from './icons'
import { Link } from './Link'
import { LogoBadge } from './Logo'

/*
  La barra lateral de la computadora. Reemplaza a la barra de abajo del celular desde 1024 px.
  - Desde 1280 px es ancha: íconos con su nombre, el nombre de la pastelería y quién entró.
  - Entre 1024 y 1279 px es angosta (88 px): solo íconos, con el nombre chico debajo.
*/
export function SideNav() {
  const route = useRoute()
  const active = sectionOf(route)
  const { user } = useSession()
  const { brand } = useBrand()
  const { newCount } = useRequests()
  const isOwner = user?.role === 'owner'

  return (
    <nav
      aria-label="Secciones"
      className="hidden w-[88px] shrink-0 flex-col items-stretch gap-5 border-r border-line bg-surface px-2 py-5 lg:flex xl:w-62 xl:px-4"
    >
      <Link to="/" className="flex items-center justify-center gap-2.5 text-ink no-underline xl:justify-start xl:px-1">
        <LogoBadge />
        <span className="hidden min-w-0 font-heading text-section xl:block">{brand.name}</span>
      </Link>

      <Link
        to="/nuevo"
        aria-label="Nuevo pedido"
        className="flex h-12 items-center justify-center gap-2 rounded-md bg-primary font-bold text-white no-underline hover:bg-primary-hover"
      >
        <PlusIcon />
        <span className="hidden xl:inline" aria-hidden="true">
          Nuevo pedido
        </span>
      </Link>

      <ul className="flex flex-col gap-1">
        {visibleSections(isOwner).map(({ id, label, to, Icon }) => {
          const isActive = id === active
          const badge = id === 'requests' && newCount > 0 ? newCount : 0
          const badgeText = badge > 9 ? '9+' : String(badge)
          return (
            <li key={id}>
              <Link
                to={to}
                aria-current={isActive ? 'page' : undefined}
                aria-label={badge ? `${label}, ${badge === 1 ? '1 nueva' : `${badge} nuevas`}` : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-[11px] leading-[14px] font-bold no-underline xl:min-h-11 xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-label ${
                  isActive ? 'bg-primary-soft text-primary-ink' : 'text-ink-muted hover:bg-muted xl:text-ink'
                }`}
              >
                <Icon />
                <span>{label}</span>
                {badge > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-3 flex h-[18px] min-w-[18px] items-center justify-center rounded-pill bg-unpaid px-1 text-[11px] leading-none font-bold text-white xl:static xl:ml-auto xl:h-[22px] xl:min-w-[22px] xl:px-1.5 xl:text-caption"
                  >
                    {badgeText}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>

      {user && (
        <div className="mt-auto flex items-center justify-center gap-2.5 border-t border-line pt-3 xl:justify-start xl:px-1">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-caption font-bold text-primary-ink"
          >
            {initials(user.name)}
          </span>
          <span className="sr-only xl:not-sr-only xl:flex xl:min-w-0 xl:flex-col">
            <span className="truncate text-label">{user.name}</span>
            <span className="text-caption text-ink-muted">{isOwner ? 'Admin' : 'Equipo'}</span>
          </span>
        </div>
      )}
    </nav>
  )
}

/** "Ana Beltrán" → "AB". Con un solo nombre, su primera letra. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return words
    .slice(0, 2)
    .map((word) => [...word][0]!.toUpperCase())
    .join('')
}
