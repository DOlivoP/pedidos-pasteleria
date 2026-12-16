import { useRequests, useSession } from '../store/context'
import { visibleSections, type SectionId } from '../utils/sections'
import { Link } from './Link'

/** La barra de secciones del celular. En computadora no se muestra: ahí está la barra lateral. */
export function BottomNav({ active }: { active: SectionId }) {
  const { newCount } = useRequests()
  const { user } = useSession()

  return (
    <nav aria-label="Secciones" className="flex shrink-0 border-t border-line bg-surface px-4 pt-1 pb-[calc(8px+env(safe-area-inset-bottom))] lg:hidden">
      {visibleSections(user?.role === 'owner')
        .filter((section) => section.inBottomNav)
        .map(({ id, label, to, Icon }) => {
          const isActive = id === active
          const badge = id === 'requests' && newCount > 0 ? newCount : 0
          return (
            <Link
              key={id}
              to={to}
              replace
              aria-current={isActive ? 'page' : undefined}
              aria-label={badge ? `${label}, ${badge === 1 ? '1 nueva' : `${badge} nuevas`}` : undefined}
              className={`flex flex-1 basis-0 flex-col items-center gap-0.5 py-2 text-caption font-bold no-underline ${isActive ? 'text-primary' : 'text-ink-muted'}`}
            >
              <span className={`relative flex h-7 w-14 items-center justify-center rounded-md ${isActive ? 'bg-primary-soft' : ''}`}>
                <Icon />
                {badge > 0 && (
                  <span aria-hidden="true" className="absolute -top-1 right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-pill bg-unpaid px-1 text-[11px] leading-none font-bold text-white">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              {label}
            </Link>
          )
        })}
    </nav>
  )
}
