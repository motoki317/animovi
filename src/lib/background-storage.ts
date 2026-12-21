import { indexedStore } from './indexed-store'

const transact = indexedStore('animovi-background', 'images')
const key = 'background'

export function loadBackground() {
  return transact('readonly', (store) => {
    const request = store.get(key)
    return () => request.result as Blob | undefined
  })
}

export function saveBackground(image: Blob) {
  return transact('readwrite', (store) => {
    store.put(image, key)
    return () => undefined
  })
}
