import type { OrderRequest } from '../types/request'
import { formatLongDate, formatTime } from './dates'
import { describeItem } from './orders'
import { formatPrice } from './payments'

/*
  Los mensajes ya escritos para avisarle al cliente por WhatsApp.
  La persona los puede cambiar antes de enviarlos desde su WhatsApp.
  TODO backend: mandarlos automáticos con la API de WhatsApp Business (tiene costo).
*/

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ''
}

/** `shopName` es el nombre de la pastelería; `paid`, lo que ya pagó; si es más de cero, el mensaje dice cuánto falta. */
export function acceptedMessage(shopName: string, request: OrderRequest, total: number, paid = 0): string {
  const when = `el ${formatLongDate(request.deliveryAt)} a las ${formatTime(request.deliveryAt)}`
  const what = request.items.map(describeItem).join(' + ').toLocaleLowerCase('es-MX')
  return (
    `Hola ${firstName(request.customer.name)}, somos ${shopName}. ` +
    `Confirmamos tu pedido para ${when}: ${what}. ` +
    `El total es de ${formatPrice(total)}.` +
    (paid > 0 ? ` Recibimos tu anticipo de ${formatPrice(paid)} y quedan ${formatPrice(total - paid)} por pagar.` : '') +
    ' Cualquier cambio, escríbenos por aquí.'
  )
}

export function rejectedMessage(shopName: string, request: OrderRequest): string {
  return (
    `Hola ${firstName(request.customer.name)}, somos ${shopName}. ` +
    `Gracias por tu pedido para el ${formatLongDate(request.deliveryAt)}. ` +
    `Lo sentimos, esta vez no podemos tomarlo. Si quieres, escríbenos y vemos otra fecha.`
  )
}
