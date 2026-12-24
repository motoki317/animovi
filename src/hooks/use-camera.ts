import { useEffect, useState } from 'react'

export function useCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    let mounted = true
    let acquired: MediaStream | null = null
    const stopTracks = (s: MediaStream) => s.getTracks().forEach((track) => track.stop())

    async function initCamera() {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        })
        if (!mounted) {
          stopTracks(mediaStream)
          return
        }
        acquired = mediaStream
        mediaStream.getVideoTracks()[0].addEventListener('ended', () => {
          if (mounted) setError(new Error('The camera stopped.'))
        })
        setStream(mediaStream)
      } catch (e) {
        if (mounted) setError(e instanceof Error ? e : new Error('Camera access denied'))
      }
    }

    initCamera()

    return () => {
      mounted = false
      if (acquired) stopTracks(acquired)
    }
  }, [])

  return { stream, error }
}
