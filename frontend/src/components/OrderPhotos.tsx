import { useState } from 'react'
import { navigate } from '../router'
import { useOrders } from '../store/context'
import type { Order, OrderPhoto } from '../types/order'
import { CameraIcon } from './icons'
import { PhotoPicker, PhotoViewer, StoredPhoto } from './photos'
import { Card, PrimaryButton } from './ui'

const PHOTO_GROUPS = [
  { kind: 'reference', title: 'Referencia', add: 'Agregar referencia' },
  { kind: 'finished', title: 'Terminado', add: 'Agregar foto del pastel' },
] as const

/**
 * Las fotos del pedido: cómo lo quieren y cómo quedó. Las del pastel terminado
 * se pueden pasar al catálogo desde el visor.
 */
export function PhotosCard({ order }: { order: Order }) {
  const { addPhoto, removePhoto, savingIds } = useOrders()
  const [viewing, setViewing] = useState<OrderPhoto>()
  const saving = savingIds.has(order.id)

  return (
    <Card>
      <span className="font-bold">Fotos</span>
      {PHOTO_GROUPS.map((group) => {
        const photos = order.photos.filter((p) => p.kind === group.kind)
        // El pastel terminado solo se puede fotografiar si el pedido sigue en pie.
        if (group.kind === 'finished' && order.status === 'cancelled' && photos.length === 0) return null
        return (
          <div key={group.kind} className="flex flex-col gap-2">
            <div className="text-label">{group.title}</div>
            <div className="flex flex-wrap gap-2">
              {photos.map((photo) => (
                <button key={photo.id} type="button" onClick={() => setViewing(photo)} aria-label={`Ver foto: ${group.title.toLocaleLowerCase('es-MX')}`}>
                  <StoredPhoto id={photo.id} alt="" className="size-20 rounded-md" />
                </button>
              ))}
              {order.status !== 'cancelled' && (
                <PhotoPicker
                  onPick={(blob) => void addPhoto(order.id, blob, group.kind)}
                  className={`flex size-20 flex-col items-center justify-center gap-1 rounded-md border-[1.5px] border-dashed border-line-strong bg-surface px-1 text-center text-caption text-ink-muted ${saving ? 'pointer-events-none opacity-60' : ''}`}
                >
                  <CameraIcon size={20} />
                  <span className="sr-only">{group.add}</span>
                  <span aria-hidden="true">Agregar</span>
                </PhotoPicker>
              )}
            </div>
          </div>
        )
      })}

      {viewing && (
        <PhotoViewer
          id={viewing.id}
          alt={viewing.kind === 'finished' ? 'Foto del pastel terminado' : 'Foto de referencia'}
          onClose={() => setViewing(undefined)}
          actions={
            <>
              {viewing.kind === 'finished' && (
                <PrimaryButton
                  onClick={() => navigate(`/ajustes/catalogo/nuevo?pedido=${encodeURIComponent(order.id)}&foto=${encodeURIComponent(viewing.id)}`)}
                >
                  Agregar al catálogo
                </PrimaryButton>
              )}
              <button
                type="button"
                className="h-12 text-label text-white"
                onClick={() => {
                  if (!window.confirm('¿Quitar esta foto del pedido? No se puede deshacer.')) return
                  void removePhoto(order.id, viewing.id)
                  setViewing(undefined)
                }}
              >
                Quitar foto
              </button>
            </>
          }
        />
      )}
    </Card>
  )
}
