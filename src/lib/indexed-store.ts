export function indexedStore(
  database: string,
  name: string,
  options?: IDBObjectStoreParameters,
  setup?: (store: IDBObjectStore) => void,
) {
  function openDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(database, 1)
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(name, options)
        setup?.(store)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  // Settles on commit, not on request success. A quota error arrives only as an
  // abort, after every request in the transaction already succeeded.
  return async function transact<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore, abort: (reason: unknown) => void) => () => T,
  ): Promise<T> {
    const db = await openDB()
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(name, mode)
        let abortReason: unknown
        const abort = (reason: unknown) => {
          abortReason = reason
          tx.abort()
        }
        tx.onabort = () => reject(abortReason ?? tx.error ?? new Error('IndexedDB transaction aborted'))
        try {
          const readResult = run(tx.objectStore(name), abort)
          tx.oncomplete = () => resolve(readResult())
        } catch (error) {
          abort(error)
        }
      })
    } finally {
      db.close()
    }
  }
}
