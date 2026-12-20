import { isDemo, leaveDemo } from '../services/demo'

const CODE_URL = 'https://github.com/DOlivoP/pedidos-pasteleria'

/**
 * El aviso fijo de la demo. Dice que los datos son de ejemplo y que detrás de la app real hay una
 * API en Java, porque la demo corre completa en el navegador y eso no se nota al usarla.
 */
export function DemoNotice() {
  if (!isDemo()) return null
  return (
    <aside aria-label="Aviso de la demo" className="flex shrink-0 flex-wrap items-center justify-center gap-x-5 bg-ink px-4 py-1 text-center text-caption text-white">
      <p className="py-1">Estás viendo una demo con datos de ejemplo. La versión real usa una API en Java con Spring Boot.</p>
      <div className="flex gap-x-5">
        <a href={CODE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center font-bold text-white underline underline-offset-2">
          Ver el código
        </a>
        <button type="button" onClick={leaveDemo} className="h-8 font-bold underline underline-offset-2">
          Salir de la demo
        </button>
      </div>
    </aside>
  )
}
