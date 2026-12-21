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

export interface VRMMeta {
  id: number
  name: string
  size: number
  createdAt: number
  lastUsedAt: number
  thumbnail: Blob
}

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
      deleteOldestEntry(store, undefined, add)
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
    return () =>
      (request.result as StoredVRM[]).map(({ id, name, size, createdAt, lastUsedAt, thumbnail }) => ({
        id,
        name,
        size,
        createdAt,
        lastUsedAt,
        thumbnail,
      }))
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

export function getVRMCount(): Promise<number> {
  return transact('readonly', (store) => {
    const request = store.count()
    return () => request.result
  })
}

export function evictOldest(excludeId?: number): Promise<void> {
  return transact('readwrite', (store) => {
    deleteOldestEntry(store, excludeId)
    return () => undefined
  })
}

function deleteOldestEntry(
  store: IDBObjectStore,
  excludeId?: number,
  onComplete?: () => void
): void {
  const request = store.index('lastUsedAt').openKeyCursor()
  request.onsuccess = () => {
    const cursor = request.result
    if (!cursor) {
      onComplete?.()
      return
    }
    if (cursor.primaryKey === excludeId) {
      cursor.continue()
      return
    }
    store.delete(cursor.primaryKey).onsuccess = onComplete ?? null
  }
}
