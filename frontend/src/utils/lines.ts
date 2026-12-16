import type { LineOption } from '../types/order'
import type { RequestLine } from '../types/request'

/*
  Cómo se muestran los renglones de un pedido o de una solicitud. Todo sale de la copia que
  guarda cada renglón, así un pedido viejo se lee igual aunque el producto ya haya cambiado.
*/

type Line = Pick<RequestLine, 'productName' | 'quantity' | 'unitPrice' | 'options'>

/** "Pastel redondo" o "3 × Cupcakes". */
export function lineTitle(line: Line): string {
  return line.quantity > 1 ? `${line.quantity} × ${line.productName}` : line.productName
}

/** Las opciones en una línea: "20 personas, Chocolate, Topper". */
export function lineOptions(options: LineOption[]): string {
  return options.map((o) => o.name).join(', ')
}

/** Para listas: "Pastel redondo · 20 personas, Chocolate". */
export function describeLine(line: Line): string {
  const options = lineOptions(line.options)
  return options ? `${lineTitle(line)} · ${options}` : lineTitle(line)
}

export function describeLines(lines: Line[]): string {
  return lines.map(describeLine).join(' + ')
}

/** El subtotal del renglón, o null si es de un pedido de antes de los productos. */
export function lineSubtotal(line: Line): number | null {
  return line.unitPrice === null ? null : line.unitPrice * line.quantity
}

/** La suma de los renglones que tienen precio. */
export function linesTotal(lines: Line[]): number {
  return lines.reduce((sum, line) => sum + (lineSubtotal(line) ?? 0), 0)
}
