import { indexedStore } from '../indexed-store'

export const MAX_STORED_VRMS = 10

const transact = indexedStore(
  'animovi-vrm',
  'vrm-files',
  { keyPath: 'id', autoIncrement: true },
  (store) => store.createIndex('lastUsedAt', 'lastUsedAt'),
)

export interface StoredVRM {
  id: number
  data: ArrayBuffer
  thumbnail: Blob
  name: string
  size: number
  createdAt: number
  lastUsedAt: number
}

/** What the gallery shows. */
export type VRMMeta = Pick<StoredVRM, 'id' | 'name' | 'thumbnail'>

export async function saveVRM(
  data: ArrayBuffer,
  thumbnail: Blob,
  name: string,
  size: number
): Promise<number> {
  return transact('readwrite', (store, abort) => {
    let addRequest: IDBRequest<IDBValidKey>
    const add = () => {
      const now = Date.now()
      try {
        addRequest = store.add({ data, thumbnail, name, size, createdAt: now, lastUsedAt: now })
      } catch (error) {
        abort(error)
      }
    }

    const count = store.count()
    count.onsuccess = () => {
      if (count.result < MAX_STORED_VRMS) {
        add()
        return
      }
      const oldest = store.index('lastUsedAt').openKeyCursor()
      oldest.onsuccess = () => {
        if (oldest.result) store.delete(oldest.result.primaryKey).onsuccess = add
        else add()
      }
    }
    return () => addRequest.result as number
  })
}

export function loadVRM(id: number): Promise<StoredVRM | null> {
  return transact('readonly', (store) => {
    const request = store.get(id)
    return () => (request.result as StoredVRM | undefined) ?? null
  })
}

export function deleteVRM(id: number): Promise<void> {
  return transact('readwrite', (store) => {
    store.delete(id)
    return () => undefined
  })
}

export function listVRMs(): Promise<VRMMeta[]> {
  return transact('readonly', (store) => {
    const request = store.getAll()
    return () => (request.result as StoredVRM[]).map(({ id, name, thumbnail }) => ({ id, name, thumbnail }))
  })
}

function updateEntry(id: number, patch: Partial<StoredVRM>): Promise<void> {
  return transact('readwrite', (store) => {
    const request = store.get(id)
    request.onsuccess = () => {
      if (request.result) store.put({ ...request.result, ...patch })
    }
    return () => undefined
  })
}

export function updateLastUsed(id: number): Promise<void> {
  return updateEntry(id, { lastUsedAt: Date.now() })
}

export function updateThumbnail(id: number, thumbnail: Blob): Promise<void> {
  return updateEntry(id, { thumbnail })
}
