import { CheckIcon } from '../../components/icons'
import { SecondaryButton } from '../../components/ui'
import type { PublicShop } from '../../types/request'
import { capitalize, formatLongDate, formatTime } from '../../utils/dates'
import { describeLine } from '../../utils/lines'
import { formatPrice } from '../../utils/payments'
import { formatPhone } from '../../utils/phone'
import type { CartLine } from './cart'

export type SentSummary = { phone: string; deliveryAt: Date; method: 'delivery' | 'pickup'; lines: CartLine[]; estimate: number }

/** La confirmación de que la solicitud llegó, con lo que pidió para que lo revise. */
export function SentView({ shop, sent, onMore }: { shop: PublicShop; sent: SentSummary; onMore: () => void }) {
  return (
    <main className="flex h-full min-h-0 flex-col gap-6 overflow-y-auto px-6 pt-10 pb-6 *:shrink-0">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="flex size-16 items-center justify-center rounded-pill bg-paid-soft text-paid" aria-hidden="true">
          <CheckIcon size={32} strokeWidth={2.5} />
        </span>
        <h1 className="font-heading text-title">Recibimos tu solicitud</h1>
        <p className="text-ink-muted">
          {shop.name} la revisa y te escribe al {formatPhone(sent.phone)} para confirmar el precio y el anticipo. Tu fecha queda apartada cuando te
          confirmen.
        </p>
      </div>
      <dl className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
        <div>
          <dt className="text-label font-normal text-ink-muted">Qué</dt>
          {sent.lines.map((l) => (
            <dd key={l.key}>{describeLine(l.line)}</dd>
          ))}
        </div>
        <div>
          <dt className="text-label font-normal text-ink-muted">Cuándo</dt>
          <dd>
            {capitalize(formatLongDate(sent.deliveryAt))}, {formatTime(sent.deliveryAt)}
          </dd>
        </div>
        <div>
          <dt className="text-label font-normal text-ink-muted">Entrega</dt>
          <dd>{sent.method === 'delivery' ? 'A domicilio' : 'Recoger en tienda'}</dd>
        </div>
        <div>
          <dt className="text-label font-normal text-ink-muted">Total estimado</dt>
          <dd className="text-amount">{formatPrice(sent.estimate)}</dd>
        </div>
      </dl>
      <SecondaryButton type="button" onClick={onMore}>
        Pedir algo más
      </SecondaryButton>
    </main>
  )
}
