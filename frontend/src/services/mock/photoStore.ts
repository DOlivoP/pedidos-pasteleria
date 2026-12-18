import { isDemo } from '../demo'

/*
  Las fotos del modo muestra viven en IndexedDB, la base de datos del navegador
  hecha para guardar archivos. localStorage solo guarda texto y se llena con
  unas cuantas fotos.
*/

/** La demo tiene su propia base, igual que en network.ts. */
const dbName = () => (isDemo() ? 'demo-fotos' : 'pedidos-fotos')
const STORE = 'photos'

let opening: Promise<IDBDatabase> | undefined

function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName(), 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      opening = undefined
      reject(request.error)
    }
  })
  return opening
}

/** Corre una operación sobre el almacén y espera a que termine. */
async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const request = action(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(request.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

/** Se guardan los bytes y el tipo, que cualquier navegador sabe copiar dentro de IndexedDB. */
type StoredPhoto = { type: string; data: ArrayBuffer }

export async function putBlob(id: string, blob: Blob): Promise<void> {
  const value: StoredPhoto = { type: blob.type, data: await blob.arrayBuffer() }
  await run('readwrite', (store) => store.put(value, id))
}

export async function getBlob(id: string): Promise<Blob | undefined> {
  const value = await run('readonly', (store) => store.get(id) as IDBRequest<StoredPhoto | undefined>)
  return value ? new Blob([value.data], { type: value.type }) : undefined
}

export async function deleteBlob(id: string): Promise<void> {
  await run('readwrite', (store) => store.delete(id))
}

/** Borra todas las fotos del modo muestra. */
export async function clearBlobs(): Promise<void> {
  await run('readwrite', (store) => store.clear())
}
