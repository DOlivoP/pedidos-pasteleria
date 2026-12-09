import { CalendarIcon, TodayIcon } from './icons'
import { Link } from './Link'

const ITEMS = [
  { id: 'today', label: 'Hoy', to: '/', Icon: TodayIcon },
  { id: 'calendar', label: 'Calendario', to: '/calendario', Icon: CalendarIcon },
] as const

export function BottomNav({ active }: { active: 'today' | 'calendar' }) {
  return (
    <nav aria-label="Secciones" className="flex shrink-0 border-t border-line bg-surface px-4 pt-1 pb-[calc(8px+env(safe-area-inset-bottom))]">
      {ITEMS.map(({ id, label, to, Icon }) => {
        const isActive = id === active
        return (
          <Link
            key={id}
            to={to}
            replace
            aria-current={isActive ? 'page' : undefined}
            className={`flex flex-1 basis-0 flex-col items-center gap-0.5 py-2 text-caption font-bold no-underline ${isActive ? 'text-primary' : 'text-ink-muted'}`}
          >
            <span className={`flex h-7 w-14 items-center justify-center rounded-md ${isActive ? 'bg-primary-soft' : ''}`}>
              <Icon />
            </span>
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
