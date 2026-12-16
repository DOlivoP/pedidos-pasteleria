import type { ReactNode } from 'react'
import type { RequestLine } from '../types/request'
import { lineOptions, lineSubtotal, lineTitle } from '../utils/lines'
import { formatPrice } from '../utils/payments'
import { callUrl, whatsappUrl } from '../utils/phone'
import { ChatIcon, PhoneIcon } from './icons'

/* Piezas de las pantallas de detalle: pedido y solicitud. */

/** Botones para llamar o escribir al cliente. Sin un número válido, no aparecen. */
export function ContactButtons({ phone }: { phone: string }) {
  const call = callUrl(phone)
  const chat = whatsappUrl(phone)
  if (!call && !chat) return null
  const buttonClass = 'flex h-11 flex-1 basis-0 items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface text-label text-ink no-underline'
  return (
    <div className="flex gap-2 pl-8">
      {call && (
        <a href={call} className={buttonClass}>
          <PhoneIcon size={18} />
          Llamar
        </a>
      )}
      {chat && (
        <a href={chat} target="_blank" rel="noreferrer" className={buttonClass}>
          <ChatIcon size={18} />
          WhatsApp
        </a>
      )}
    </div>
  )
}

export function InfoRow({ icon, title, detail }: { icon: ReactNode; title: ReactNode; detail: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="inline-flex pt-0.5 text-primary-ink">{icon}</span>
      <div className="min-w-0">
        <div className="break-words">{title}</div>
        <div className="text-caption text-ink-muted">{detail}</div>
      </div>
    </div>
  )
}

/** Un renglón: el producto con su subtotal y, abajo, las opciones. Los pedidos de antes de los productos no traen subtotal. */
export function LineBlock({ line, separated }: { line: RequestLine; separated: boolean }) {
  const subtotal = lineSubtotal(line)
  const options = lineOptions(line.options)
  return (
    <>
      {separated && <div className="h-px bg-line" />}
      <div>
        <div className="flex items-baseline justify-between gap-4">
          <span className="font-bold">{lineTitle(line)}</span>
          {subtotal !== null && <span>{formatPrice(subtotal)}</span>}
        </div>
        {options && <div className="text-label font-normal text-ink-muted">{options}</div>}
      </div>
    </>
  )
}

export function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span>{label}</span>
      <span className={`text-right ${strong ? 'text-amount' : ''}`}>{value}</span>
    </div>
  )
}

const BANNER_STYLES = {
  ok: 'bg-paid-soft text-paid',
  alert: 'bg-unpaid-soft text-unpaid',
  pending: 'bg-deposit-soft text-deposit',
}

export function Banner({ tone, children }: { tone: keyof typeof BANNER_STYLES; children: ReactNode }) {
  const style = BANNER_STYLES[tone]
  return <div className={`flex items-center justify-center gap-2 rounded-md px-4 py-3 text-label ${style}`}>{children}</div>
}
