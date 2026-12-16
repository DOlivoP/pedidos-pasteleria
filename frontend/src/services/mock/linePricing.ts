import type { LineInput } from '../../types/order'
import type { Product } from '../../types/product'
import type { RequestLine } from '../../types/request'
import { choose } from '../../utils/linePrice'
import { ServiceError } from '../errors'

/*
  El modo muestra arma los renglones como LinePricing en la API: con los datos actuales del
  producto y las mismas reglas y mensajes. El precio nunca viene del formulario.
*/

/** Un renglón nuevo. Con `visibleOnly`, como en el link para clientes, un producto oculto no cuenta. */
export function buildLine(products: Product[], input: LineInput, visibleOnly = false): RequestLine {
  const product = products.find((p) => p.id === input.productId)
  if (!product || (visibleOnly && !product.visible)) {
    throw new ServiceError(
      'invalid',
      visibleOnly ? 'Uno de los productos ya no está disponible. Recarga la página.' : 'Uno de los productos ya no existe. Recarga y vuelve a intentarlo.',
    )
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1) throw new ServiceError('invalid', 'La cantidad debe ser mayor a cero.')
  if (input.quantity > 999) throw new ServiceError('invalid', 'La cantidad es demasiado grande.')
  const choice = choose(product, input.optionIds)
  if (choice.tooMany.length > 0) throw new ServiceError('invalid', `En ${product.name} solo se escoge una opción de ${choice.tooMany[0].name}.`)
  if (choice.missing.length > 0) throw new ServiceError('invalid', `En ${product.name} falta escoger ${choice.missing[0].name}.`)
  if (choice.unknownIds.length > 0) throw new ServiceError('invalid', `Una de las opciones ya no existe en ${product.name}. Recarga y vuelve a intentarlo.`)
  return {
    productId: product.id,
    productName: product.name,
    quantity: input.quantity,
    unitPrice: choice.unitPrice,
    options: choice.chosen.map(({ group, option }) => ({ optionId: option.id, group: group.name, name: option.name, price: option.price })),
  }
}
