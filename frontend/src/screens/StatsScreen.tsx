import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { BottomNav } from '../components/BottomNav'
import { HelpButton, HelpNote } from '../components/Help'
import { BackIcon, ChartIcon, ForwardIcon } from '../components/icons'
import { ListSkeleton, LoadError, StateMessage } from '../components/states'
import { Link } from '../components/Link'
import { Card } from '../components/ui'
import { ServiceError } from '../services/errors'
import { getStats } from '../services/statsService'
import { useSession } from '../store/context'
import { useUnpaid } from '../store/useUnpaid'
import type { Channel } from '../types/order'
import type { SeriesPoint, Stats, StatsPeriod, StatsTotals } from '../types/stats'
import { capitalize, DAY_INITIALS, dateKey, formatDayMonth, formatLongDate, isSameDay, MONTHS, startOfDay } from '../utils/dates'
import { remainingTotal } from '../utils/orders'
import { formatPrice } from '../utils/payments'
import { navigate } from '../router'
import { periodAfter, periodAround, periodBefore, readStatsParams, statsPath, type Range } from '../utils/stats'
import { useHelp } from '../utils/useHelp'
import { useNow } from '../utils/useNow'

/*
  El Resumen: cómo va el negocio en un día, una semana, un mes o un año. Solo lo ve la dueña.
  Los números salen de getStats, el mismo cálculo que usa la IA (decisión 34).
*/

const PERIODS: { value: StatsPeriod; label: string }[] = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
]

const CHANNELS: Record<Channel, { label: string; color: string }> = {
  whatsapp: { label: 'WhatsApp', color: 'bg-primary' },
  link: { label: 'Tu link', color: 'bg-primary/65' },
  'in-person': { label: 'En persona', color: 'bg-primary/40' },
  facebook: { label: 'Facebook', color: 'bg-primary/20' },
}

type Load = { status: 'loading' } | { status: 'error'; forbidden: boolean } | { status: 'ready'; stats: Stats }

/** Lo que regresó una petición, marcado con lo que se pidió. */
type Result = { key: string; load: Load }

/** period y from vienen de la dirección (ver statsPath), para no perder el periodo al volver. */
export function StatsScreen({ period: periodParam, from }: { period?: string; from?: string }) {
  const { user } = useSession()
  const isOwner = user?.role === 'owner'
  const help = useHelp('stats')
  const now = useNow()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result>()
  const { period, day } = readStatsParams(periodParam, from, now)
  // Reemplaza la entrada del historial, como el Calendario: Atrás sale del Resumen en un toque.
  const show = (nextPeriod: StatsPeriod, date: Date) => navigate(statsPath(nextPeriod, date), { replace: true })

  const range = periodAround(period, day)
  // No hay flecha hacia adelante si el periodo ya incluye hoy.
  const isCurrent = range.end > now
  const key = `${period}|${dateKey(range.first)}|${attempt}`
  // Mientras no llegue la respuesta de lo que se ve ahora, se muestra cargando.
  const load: Load = result?.key === key ? result.load : { status: 'loading' }

  useEffect(() => {
    // Al equipo no se le piden: el servidor respondería 403.
    if (!isOwner) return
    let cancelled = false
    getStats(period, day).then(
      (stats) => !cancelled && setResult({ key, load: { status: 'ready', stats } }),
      (error: unknown) => !cancelled && setResult({ key, load: { status: 'error', forbidden: error instanceof ServiceError && error.code === 'forbidden' } }),
    )
    return () => {
      cancelled = true
    }
    // key ya incluye el periodo, el día y el intento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, isOwner])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  if (!isOwner) {
    return (
      <Layout help={null}>
        <OnlyOwner />
      </Layout>
    )
  }

  return (
    <Layout help={<HelpButton open={help.open} onOpen={help.reopen} />}>
      <HelpNote open={help.open} onClose={help.close}>
        Son las mismas cuentas que hace la IA cuando le preguntas por tu negocio, así que puedes comparar sus respuestas.
      </HelpNote>

      {/* En computadora el periodo sube junto al título y deja el ancho a las tarjetas. */}
      <div className="flex flex-col gap-2 lg:absolute lg:top-5 lg:right-8 lg:flex-row-reverse lg:items-center lg:gap-4">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Periodo anterior" onClick={() => show(period, periodBefore(period, range).first)} className="inline-flex size-12 items-center justify-center rounded-md text-ink">
            <BackIcon />
          </button>
          <h2 className="font-heading text-section lg:min-w-48 lg:text-center" aria-live="polite">
            {periodLabel(period, range, now)}
          </h2>
          <button
            type="button"
            aria-label="Periodo siguiente"
            disabled={isCurrent}
            onClick={() => show(period, periodAfter(period, range).first)}
            className="inline-flex size-12 items-center justify-center rounded-md text-ink disabled:text-line-strong"
          >
            <ForwardIcon />
          </button>
        </div>
        <div role="radiogroup" aria-label="Periodo" className="flex gap-1 rounded-md bg-muted p-1 lg:w-80">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              role="radio"
              aria-checked={p.value === period}
              // Al cambiar de tamaño se queda en el periodo que contiene al día que se veía. Si se veía
              // el periodo actual, cuenta hoy: de esta semana se pasa a este mes aunque empezara en el anterior.
              onClick={() => show(p.value, isCurrent ? now : day)}
              className={`h-10 flex-1 basis-0 rounded-sm text-label ${p.value === period ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/*
        En el celular, una tarjeta debajo de otra, con Por cobrar al final. En computadora, una
        cuadrícula de tres columnas: Ventas ocupa dos columnas y dos filas, y a su lado van el
        dinero que entró y lo que falta por cobrar. Las clases lg:order-* deciden ese orden.
      */}
      <div className="flex flex-col gap-4 *:shrink-0 lg:grid lg:grid-cols-3 lg:items-start">
        {load.status === 'loading' ? (
          <div className="lg:order-1 lg:col-span-2">
            <ListSkeleton label="Cargando el resumen…" rows={3} />
          </div>
        ) : load.status === 'error' ? (
          <div className="lg:order-1 lg:col-span-2">
            {load.forbidden ? <OnlyOwner /> : <LoadError onRetry={retry} title="No pudimos cargar el resumen" message="Puede ser el internet. Vuelve a intentarlo en un momento." />}
          </div>
        ) : load.stats.sales.count === 0 && load.stats.collected.count === 0 ? (
          <StateMessage icon={<ChartIcon size={24} />} title="Sin movimiento en este periodo" className="lg:order-1 lg:col-span-2">
            No hay entregas ni pagos en estas fechas. Prueba con el periodo anterior o uno más largo.
          </StateMessage>
        ) : (
          <StatsCards stats={load.stats} today={now} />
        )}

        <UnpaidCard today={now} />
      </div>
    </Layout>
  )
}

function Layout({ help, children }: { help: ReactNode; children: ReactNode }) {
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-1 px-4 pt-5 pb-2 lg:min-h-[76px] lg:px-8">
        <h1 className="grow font-heading text-title lg:grow-0 lg:text-[30px] lg:leading-[38px]">Resumen</h1>
        {help}
      </header>
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6 lg:px-8 *:shrink-0">{children}</main>
      <BottomNav active="stats" />
    </div>
  )
}

function OnlyOwner() {
  return (
    <StateMessage icon={<ChartIcon size={24} />} title="Solo un admin ve el Resumen">
      Aquí están las ventas y lo que cobró cada quien. Si lo necesitas, pídele a un admin que te dé ese permiso en Ajustes.
    </StateMessage>
  )
}

function StatsCards({ stats, today }: { stats: Stats; today: Date }) {
  const compareTo = previousLabel(stats.period, stats.from)
  const maxPieces = Math.max(1, ...stats.topProducts.map((p) => p.pieces))
  const channelOrders = stats.channels.reduce((sum, c) => sum + c.orders, 0)
  const { favorites, requests, customers } = stats

  return (
    <>
      <Card className="lg:order-1 lg:col-span-2 lg:row-span-2 lg:self-stretch">
        <CardTitle title="Ventas" caption="Entregas del periodo, sin los cancelados." />
        <div className="flex flex-col gap-1">
          <span className="text-[2rem] leading-10 font-bold tracking-tight">{formatPrice(stats.sales.amount)}</span>
          <span>
            {plural(stats.sales.count, 'pedido', 'pedidos')} · <Change totals={stats.sales} compareTo={compareTo} />
          </span>
        </div>
        <SalesChart series={stats.series} period={stats.period} today={today} />
      </Card>

      <Card className="lg:order-1">
        <CardTitle title="Dinero que entró" caption="Pagos recibidos en el periodo, de cualquier pedido." />
        <div className="flex items-baseline justify-between gap-3">
          <span>{plural(stats.collected.count, 'pago', 'pagos')}</span>
          <span className="text-amount">{formatPrice(stats.collected.amount)}</span>
        </div>
        <span className="text-label font-normal">
          <Change totals={stats.collected} compareTo={compareTo} />
        </span>
      </Card>

      {stats.topProducts.length > 0 && (
        <Card className="lg:order-3">
          <CardTitle title="Lo que más se vende" caption="Por piezas entregadas." />
          <ul className="flex flex-col gap-3">
            {stats.topProducts.map((p) => (
              <li key={p.name} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-bold">{p.name}</span>
                  <span className="shrink-0 font-bold">{plural(p.pieces, 'pieza', 'piezas')}</span>
                </div>
                <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-pill bg-muted">
                  <span className="block h-full rounded-pill bg-primary" style={{ width: `${Math.round((p.pieces / maxPieces) * 100)}%` }} />
                </span>
                <span className="text-label font-normal text-ink-muted">{formatPrice(p.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {favorites && favorites.options.length > 0 && (
        <Card className="lg:order-3">
          <CardTitle title="Lo favorito" caption={`Lo más pedido en ${favorites.productName}.`} />
          <ul className="flex flex-col gap-2.5">
            {favorites.options.map((o) => (
              <li key={o.group} className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="text-label font-normal text-ink-muted">{o.group}</span>
                  <span className="truncate font-bold">{o.option}</span>
                </span>
                <span className="shrink-0 text-label font-normal">
                  <b>{o.percent} %</b> de las piezas
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(channelOrders > 0 || requests.received > 0) && (
        <Card className="lg:order-3">
          <CardTitle title="De dónde vienen" caption="Por dónde llegó cada pedido." />
          {channelOrders > 0 && (
            <>
              <div aria-hidden="true" className="flex h-3.5 gap-0.5 overflow-hidden rounded-pill">
                {stats.channels
                  .filter((c) => c.orders > 0)
                  .map((c) => (
                    <span key={c.channel} className={CHANNELS[c.channel].color} style={{ flex: c.orders }} />
                  ))}
              </div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-2 lg:grid-cols-1">
                {stats.channels.map((c) => (
                  <li key={c.channel} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className={`size-2.5 rounded-[3px] ${CHANNELS[c.channel].color}`} />
                      {CHANNELS[c.channel].label}
                    </span>
                    <span className="font-bold">{c.orders}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {requests.received > 0 && (
            <p className="border-t border-line pt-3 text-label font-normal">
              Llegaron <b>{plural(requests.received, 'solicitud', 'solicitudes')}</b> por el link
              {requests.accepted > 0 ? (
                <>
                  {' '}
                  y aceptaste <b>{requests.accepted}</b>.
                </>
              ) : (
                '. Todavía no aceptas ninguna.'
              )}
              {requests.pending > 0 && ` ${plural(requests.pending, 'sigue', 'siguen')} sin respuesta.`}
            </p>
          )}
        </Card>
      )}

      {stats.topCustomers.length > 0 && (
        <Card className="lg:order-3">
          <CardTitle title="Clientes" caption="Quién te compró y los que más gastaron." />
          <dl className="grid grid-cols-3 gap-2 text-center">
            <CustomerCount label="Compraron" value={customers.buyers} />
            <CustomerCount label="Nuevos" value={customers.newCustomers} />
            <CustomerCount label="Repiten" value={customers.repeaters} />
          </dl>
          <ul className="flex flex-col gap-2">
            {stats.topCustomers.map((c) => (
              <li key={`${c.name}-${c.phone}`} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{c.name}</span>
                <span className="shrink-0 text-label font-normal">
                  {plural(c.orders, 'pedido', 'pedidos')} · <b>{formatPrice(c.amount)}</b>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {stats.team.length > 0 && (
        <Card className="lg:order-3">
          <CardTitle title="Equipo" caption="Lo que anotó y lo que cobró cada quien." />
          <table className="w-full text-left">
            <thead className="text-label text-ink-muted">
              <tr>
                <th className="pb-1 font-semibold">Persona</th>
                <th className="pb-1 text-right font-semibold">Anotó</th>
                <th className="pb-1 text-right font-semibold">Cobró</th>
              </tr>
            </thead>
            <tbody>
              {stats.team.map((t) => (
                <tr key={t.name}>
                  <td className="py-1">{t.name}</td>
                  <td className="py-1 text-right">{plural(t.ordersCreated, 'pedido', 'pedidos')}</td>
                  <td className="py-1 text-right font-bold">{formatPrice(t.amountReceived)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  )
}

const MONTH_INITIALS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

/**
 * Las barras de la venta día por día (o mes por mes en el año). Sin librería: cada barra es un
 * span con su altura en porcentaje. Para lectores de pantalla la gráfica entera es una imagen
 * con su descripción, que dice el mejor día con palabras.
 */
function SalesChart({ series, period, today }: { series: SeriesPoint[]; period: StatsPeriod; today: Date }) {
  const max = Math.max(0, ...series.map((p) => p.amount))
  if (max === 0) return null

  const byMonth = period === 'year'
  const isNow = (date: Date) => (byMonth ? date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() : isSameDay(date, today))
  const best = series.reduce((a, b) => (b.amount > a.amount ? b : a))
  const bestText = byMonth
    ? `El mejor mes fue ${MONTHS[best.date.getMonth()]}, con ${formatPrice(best.amount)}.`
    : `El mejor día fue el ${formatLongDate(best.date).replace(/ de .*$/, '')}, con ${formatPrice(best.amount)}.`

  // En el mes no caben 31 letras: solo el primer día, hoy y el último.
  const label = (point: SeriesPoint, i: number): string => {
    if (byMonth) return MONTH_INITIALS[point.date.getMonth()]
    if (period === 'week') return DAY_INITIALS[point.date.getDay()]
    if (isNow(point.date)) return 'Hoy'
    return i === 0 || i === series.length - 1 ? String(point.date.getDate()) : ''
  }

  return (
    <div role="img" aria-label={`Ventas por ${byMonth ? 'mes' : 'día'}. ${bestText}`} className="flex flex-col gap-1.5">
      <div className={`flex h-28 items-end lg:h-40 ${series.length > 20 ? 'gap-0.5' : 'gap-2'}`}>
        {series.map((p) => (
          <span
            key={dateKey(p.date)}
            className={`flex-1 rounded-t-[3px] ${p.amount === 0 ? 'bg-line' : isNow(p.date) ? 'bg-primary' : 'bg-primary/45'}`}
            style={{ height: p.amount === 0 ? '4px' : `max(4px, ${Math.round((p.amount / max) * 100)}%)` }}
          />
        ))}
      </div>
      <div className={`flex ${series.length > 20 ? 'gap-0.5' : 'gap-2'}`}>
        {series.map((p, i) => (
          <span key={dateKey(p.date)} className="relative flex flex-1 justify-center">
            <span className={`text-[11px] leading-[14px] whitespace-nowrap ${isNow(p.date) ? 'font-bold text-primary-ink' : 'text-ink-muted'}`}>{label(p, i)}</span>
          </span>
        ))}
      </div>
      <p className="text-label font-normal text-ink-muted">{bestText}</p>
    </div>
  )
}

/**
 * Lo que falta por cobrar hoy, de todos los pedidos pendientes. Va fuera de las tarjetas del
 * periodo porque no cambia con él: el saldo de un pedido de enero se debe igual viendo diciembre.
 */
function UnpaidCard({ today }: { today: Date }) {
  const { unpaid, retry } = useUnpaid()
  const overdue = unpaid.status === 'ready' ? unpaid.orders.filter((o) => o.deliveryAt < startOfDay(today)) : []

  return (
    <Card className="lg:order-2">
      <CardTitle title="Por cobrar" caption="Lo que deben los pedidos pendientes, al día de hoy. No cambia con el periodo." />
      {unpaid.status === 'loading' ? (
        <ListSkeleton label="Cargando lo que falta por cobrar…" rows={1} />
      ) : unpaid.status === 'error' ? (
        <LoadError onRetry={retry} title="No pudimos cargar lo que falta por cobrar" message="Puede ser el internet. Vuelve a intentarlo en un momento." />
      ) : unpaid.orders.length === 0 ? (
        <p>Todos los pedidos pendientes ya están pagados.</p>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <span>{plural(unpaid.orders.length, 'pedido', 'pedidos')}</span>
            <span className="text-amount">{formatPrice(unpaid.total)}</span>
          </div>
          {overdue.length > 0 && (
            <p className="text-label font-normal">
              <span className="font-bold text-unpaid">{plural(overdue.length, 'pedido atrasado', 'pedidos atrasados')}</span>: {formatPrice(remainingTotal(overdue))}. Ya pasó su fecha y {overdue.length === 1 ? 'no se ha entregado' : 'no se han entregado'}.
            </p>
          )}
          <Link to="/por-cobrar" className="flex h-12 items-center justify-center rounded-md border border-line-strong text-label text-primary-ink no-underline">
            Ver pedidos por cobrar
          </Link>
        </>
      )}
    </Card>
  )
}

function CardTitle({ title, caption }: { title: string; caption: string }) {
  return (
    <div className="flex flex-col">
      <h2 className="font-heading text-section">{title}</h2>
      <p className="text-label font-normal text-ink-muted">{caption}</p>
    </div>
  )
}

/** "34 % más que la semana anterior". Dice más o menos con palabras, no solo con el color. */
function Change({ totals, compareTo }: { totals: StatsTotals; compareTo: string }) {
  if (totals.changePercent === null) return <span className="text-ink-muted">sin nada {compareTo.replace(/^que /, '')} para comparar</span>
  if (totals.changePercent === 0) return <span>igual {compareTo}</span>
  const up = totals.changePercent > 0
  return (
    <span>
      <span className={`font-bold ${up ? 'text-paid' : 'text-unpaid'}`}>
        {Math.abs(totals.changePercent)} % {up ? 'más' : 'menos'}
      </span>{' '}
      {compareTo}
    </span>
  )
}

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('es-MX')} ${n === 1 ? one : many}`
}

/** "Hoy, martes 15", "14 al 20 de diciembre", "Diciembre 2026" o "2026". */
function periodLabel(period: StatsPeriod, range: Range, today: Date): string {
  const last = new Date(range.end.getFullYear(), range.end.getMonth(), range.end.getDate() - 1)
  switch (period) {
    case 'day':
      return isSameDay(range.first, today) ? `Hoy, ${formatLongDate(range.first).replace(/ de .*$/, '')}` : capitalize(formatLongDate(range.first))
    case 'week':
      return range.first.getMonth() === last.getMonth()
        ? `${range.first.getDate()} al ${formatDayMonth(last)}`
        : `${formatDayMonth(range.first)} al ${formatDayMonth(last)}`
    case 'month':
      return `${capitalize(MONTHS[range.first.getMonth()])} ${range.first.getFullYear()}`
    case 'year':
      return String(range.first.getFullYear())
  }
}

/** Contra qué se compara: "que el día anterior", "que en noviembre"… */
function previousLabel(period: StatsPeriod, from: Date): string {
  switch (period) {
    case 'day':
      return 'que el día anterior'
    case 'week':
      return 'que la semana anterior'
    case 'month':
      return `que en ${MONTHS[(from.getMonth() + 11) % 12]}`
    case 'year':
      return `que en ${from.getFullYear() - 1}`
  }
}

function CustomerCount({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col rounded-md bg-muted px-2 py-2">
      <dt className="order-2 text-label font-normal text-ink-muted">{label}</dt>
      <dd className="order-1 text-amount">{value.toLocaleString('es-MX')}</dd>
    </div>
  )
}
