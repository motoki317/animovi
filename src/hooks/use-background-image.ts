import { useEffect, useState } from 'react'
import { loadBackground, saveBackground } from '../lib/background-storage'

export function useBackgroundImage() {
  const [image, setImage] = useState<Blob>()
  const [url, setUrl] = useState<string>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (image) return
    let cancelled = false
    loadBackground().then((saved) => {
      if (!cancelled && saved) setImage((current) => current ?? saved)
    }).catch(() => {
      if (!cancelled) setError('Could not load the background. Check browser storage permissions.')
    })
    return () => { cancelled = true }
  }, [image])

  useEffect(() => {
    if (!image) return
    const objectUrl = URL.createObjectURL(image)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [image])

  async function upload(file: File) {
    try {
      await saveBackground(file)
      setImage(file)
      setError(undefined)
    } catch (cause) {
      setError(cause instanceof DOMException && cause.name === 'QuotaExceededError'
        ? 'Not enough browser storage. Free up space or choose a smaller background.'
        : 'Could not save the background. Check browser storage permissions and try again.')
    }
  }

  return { url, error, upload }
}
