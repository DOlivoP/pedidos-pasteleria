import { encode } from 'uqr'
import { isApiEnabled } from '../services/http'
import { DEMO_PASSWORD } from '../services/mock/users'
import { useBrand } from '../store/context'
import { LogoBadge } from './Logo'

/*
  Panel de presentación de la app.
  Solo aparece en pantallas grandes (computadora), a un lado de la app,
  que se ve dentro de un marco de celular. En el celular no se muestra.
*/

const FEATURES = [
  'Los pedidos del día, con los atrasados primero.',
  'Anticipos y lo que falta por cobrar de cada pedido.',
  'Calendario del mes para ver la carga de trabajo.',
  'Precio sugerido según tamaño, sabor y extras.',
  'Un link para que los clientes manden su pedido.',
  'Catálogo con fotos para que el cliente pida uno así.',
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
      <path d={path} className="fill-ink" />
    </svg>
  )
}

export function DemoShowcase() {
  const brandName = useBrand().brand.name
  const url = window.location.origin
  const shortUrl = window.location.host

  return (
    <aside className="hidden w-full max-w-md flex-col gap-6 lg:flex">
      <header className="flex items-center gap-4">
        <LogoBadge />
        <div>
          <h1 className="font-heading text-title">{brandName}</h1>
          <p className="text-label font-normal text-ink-muted">App de pedidos</p>
        </div>
      </header>

      <p>
        Una app para que el equipo de una pastelería lleve sus pedidos desde el celular: qué lleva cada pastel, cuándo se
        entrega y cuánto falta por cobrar.
      </p>

      <section className="rounded-md border border-line bg-surface/80 p-4">
        <h2 className="text-label">Pruébala aquí mismo</h2>
        {isApiEnabled() ? (
          <p className="mt-1 text-caption text-ink-muted">
            Crea una cuenta con tu correo y una contraseña; te llega un código para confirmar el correo. Si nadie la ha usado en un rato, el servidor
            tarda hasta un minuto en despertar.
          </p>
        ) : (
          <p className="mt-1 text-caption text-ink-muted">
            Entra con <strong className="font-bold text-ink">ana@ejemplo.com</strong> o <strong className="font-bold text-ink">luis@ejemplo.com</strong> y la contraseña{' '}
            <strong className="font-bold text-ink">{DEMO_PASSWORD}</strong>, o crea una cuenta. No se manda ningún correo: si pides un código, la app
            te lo muestra en pantalla.
            Los pedidos son de ejemplo y lo que hagas se guarda solo en tu navegador.
          </p>
        )}
      </section>

      <ul className="flex flex-col gap-2">
        {FEATURES.map((f) => (
          <li key={f} className="flex gap-3">
            <span aria-hidden="true" className="mt-2.5 size-1.5 shrink-0 rounded-pill bg-primary" />
            {f}
          </li>
        ))}
      </ul>

      <section className="flex items-center gap-4">
        <QrCode text={url} />
        <div>
          <h2 className="text-label">Ábrela en tu celular</h2>
          <p className="mt-1 text-caption text-ink-muted">
            Escanea el código con la cámara. Desde el navegador puedes instalarla en tu pantalla de inicio.
          </p>
          <p className="mt-1 text-caption font-bold text-primary-ink">{shortUrl}</p>
        </div>
      </section>

      <footer className="flex flex-col gap-3 border-t border-line pt-4">
        <ul className="flex flex-wrap gap-2" aria-label="Tecnologías">
          {TECH.map((t) => (
            <li key={t} className="rounded-pill border border-line bg-surface/80 px-3 py-0.5 text-caption">
              {t}
            </li>
          ))}
        </ul>
        <p className="text-caption text-ink-muted">
          Diseño y desarrollo:{' '}
          <a href="https://danielolivo-omega.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline-offset-2 hover:underline">
            Daniel Olivo
          </a>
        </p>
      </footer>
    </aside>
  )
}
