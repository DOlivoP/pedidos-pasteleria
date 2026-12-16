import type { ProductPhotoDraft } from '../store/context'
import type { OptionGroup, Product, ProductInput } from '../types/product'
import { newId } from './orders'

/*
  El borrador del formulario de productos. Los precios van como texto mientras se
  escriben, y cada grupo y opción lleva una clave local para la lista de React y para
  la dirección del editor de grupos. El id solo lo traen los que ya existían.
*/

export type OptionDraft = { key: string; id?: string; name: string; price: string }

export type GroupDraft = {
  key: string
  id?: string
  name: string
  required: boolean
  multiple: boolean
  setsPrice: boolean
  options: OptionDraft[]
}

export type ProductDraft = {
  name: string
  category: string
  description: string
  basePrice: string
  visible: boolean
  photo: ProductPhotoDraft | null
  groups: GroupDraft[]
}

export function emptyOption(): OptionDraft {
  return { key: newId(), name: '', price: '' }
}

export function emptyGroup(): GroupDraft {
  return { key: newId(), name: '', required: false, multiple: false, setsPrice: false, options: [emptyOption()] }
}

function groupToDraft(group: OptionGroup): GroupDraft {
  return { ...group, key: group.id, options: group.options.map((o) => ({ key: o.id, id: o.id, name: o.name, price: String(o.price) })) }
}

export function productToDraft(product: Product | undefined): ProductDraft {
  if (!product) return { name: '', category: '', description: '', basePrice: '', visible: true, photo: null, groups: [] }
  return {
    name: product.name,
    category: product.category,
    description: product.description,
    basePrice: String(product.basePrice),
    visible: product.visible,
    photo: product.photoId ? { kind: 'stored', id: product.photoId } : null,
    groups: product.groups.map(groupToDraft),
  }
}

/** Un precio escrito: vacío cuenta como 0. */
export function amount(text: string): number {
  return text.trim() === '' ? 0 : Number(text)
}

/** El grupo como lo vería la app ya guardado, para la vista previa y el precio. */
export function draftToGroup(group: GroupDraft): OptionGroup {
  return {
    ...group,
    id: group.id ?? group.key,
    options: group.options.map((o) => ({ id: o.id ?? o.key, name: o.name.trim(), price: amount(o.price) })),
  }
}

/** Lo que se manda al guardar. El servicio quita espacios y revisa las reglas. */
export function draftToInput(draft: ProductDraft): Omit<ProductInput, 'photoId'> {
  return {
    name: draft.name,
    category: draft.category,
    description: draft.description,
    // Con un grupo que define el precio, el precio base no se usa.
    basePrice: draft.groups.some((g) => g.setsPrice) ? 0 : amount(draft.basePrice),
    visible: draft.visible,
    groups: draft.groups.map((group) => ({
      id: group.id,
      name: group.name,
      required: group.required,
      multiple: group.multiple,
      setsPrice: group.setsPrice,
      options: group.options.map((o) => ({ id: o.id, name: o.name, price: amount(o.price) })),
    })),
  }
}

/**
 * Revisa un grupo antes de regresar al producto. Los renglones vacíos se quitan.
 * Regresa el grupo limpio o el primer problema, con un mensaje para la persona.
 */
export function checkGroup(group: GroupDraft): { group: GroupDraft } | { error: string } {
  const options = group.options.filter((o) => o.name.trim() || o.price.trim())
  if (!group.name.trim()) return { error: 'Escribe el nombre del grupo.' }
  if (options.length === 0) return { error: 'Agrega al menos una opción.' }
  if (options.some((o) => !o.name.trim())) return { error: 'Hay una opción con precio pero sin nombre.' }
  const names = options.map((o) => o.name.trim().toLocaleLowerCase('es-MX'))
  const repeated = names.find((n, i) => names.indexOf(n) !== i)
  if (repeated) return { error: `La opción "${options[names.indexOf(repeated)].name.trim()}" está repetida.` }
  return { group: { ...group, options } }
}
