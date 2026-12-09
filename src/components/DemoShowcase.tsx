import { encode } from 'uqr'
import { DEMO_PASSWORD } from '../services/authService'
import { brand } from '../config/brand'
import { LogoBadge } from './Logo'

/*
  Panel de presentación del modo muestra.
  Solo aparece en pantallas grandes (computadora), a un lado de la app,
  que se ve dentro de un marco de celular. En el celular no se muestra.
*/

const FEATURES = [
  'Los pedidos del día, con los atrasados primero.',
  'Anticipos y lo que falta por cobrar de cada pedido.',
  'Calendario del mes para ver la carga de trabajo.',
  'Funciona sin internet y se instala como una app.',
]

const TECH = ['React', 'TypeScript', 'Tailwind CSS', 'PWA']

/** Código QR dibujado como un solo trazo de SVG. */
function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 1 })
  let path = ''
  data.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) path += `M${x} ${y}h1v1h-1z`
    }),
  )
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="size-28 shrink-0 rounded-sm bg-white" shapeRendering="crispEdges" role="img" aria-label={`Código QR para abrir ${text}`}>
      <path d={path} className="fill-tinta" />
    </svg>
  )
}

export function DemoShowcase() {
  const url = window.location.origin
  const shortUrl = window.location.host

  return (
    <aside className="hidden w-full max-w-md flex-col gap-6 lg:flex">
      <header className="flex items-center gap-4">
        <LogoBadge />
        <div>
          <h1 className="font-titulos text-titulo-pantalla">{brand.name}</h1>
          <p className="text-etiqueta font-normal text-tinta-suave">App de pedidos</p>
        </div>
      </header>

      <p>
        Una app para que el equipo de una pastelería lleve sus pedidos desde el celular: qué lleva cada pastel, cuándo se
        entrega y cuánto falta por cobrar.
      </p>

      <section className="rounded-md border border-borde bg-superficie/80 p-4">
        <h2 className="text-etiqueta">Pruébala aquí mismo</h2>
        <p className="mt-1 text-detalle text-tinta-suave">
          Elige a cualquiera de las dos personas y entra con la contraseña{' '}
          <strong className="rounded-sm bg-rosa-suave px-1.5 py-0.5 font-bold text-rosa-fuerte">{DEMO_PASSWORD}</strong>.
          Los pedidos son de ejemplo y lo que hagas se guarda solo en tu navegador.
        </p>
      </section>

      <ul className="flex flex-col gap-2">
        {FEATURES.map((f) => (
          <li key={f} className="flex gap-3">
            <span aria-hidden="true" className="mt-2.5 size-1.5 shrink-0 rounded-pill bg-rosa-fuerte" />
            {f}
          </li>
        ))}
      </ul>

      <section className="flex items-center gap-4">
        <QrCode text={url} />
        <div>
          <h2 className="text-etiqueta">Ábrela en tu celular</h2>
          <p className="mt-1 text-detalle text-tinta-suave">
            Escanea el código con la cámara. Desde el navegador puedes instalarla en tu pantalla de inicio.
          </p>
          <p className="mt-1 text-detalle font-bold text-dorado-oscuro">{shortUrl}</p>
        </div>
      </section>

      <footer className="flex flex-col gap-3 border-t border-borde pt-4">
        <ul className="flex flex-wrap gap-2" aria-label="Tecnologías">
          {TECH.map((t) => (
            <li key={t} className="rounded-pill border border-borde bg-superficie/80 px-3 py-0.5 text-detalle">
              {t}
            </li>
          ))}
        </ul>
        <p className="text-detalle text-tinta-suave">
          Diseño y desarrollo:{' '}
          <a href="https://danielolivo-omega.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-bold text-rosa-fuerte underline-offset-2 hover:underline">
            Daniel Olivo
          </a>
        </p>
      </footer>
    </aside>
  )
}
