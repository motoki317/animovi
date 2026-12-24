export function isVideoReady(video: HTMLVideoElement): boolean {
  return video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0
}

export interface WaitForVideoReadyOptions {
  timeoutMs: number
  signal?: AbortSignal
}

export function waitForVideoReady(
  video: HTMLVideoElement,
  { timeoutMs, signal }: WaitForVideoReadyOptions
): Promise<void> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    if (isVideoReady(video)) {
      resolve()
      return
    }

    let timeoutId: ReturnType<typeof setTimeout> | null = null

    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady)
      video.removeEventListener('canplay', onReady)
      signal?.removeEventListener('abort', onAbort)
      if (timeoutId !== null) {
        clearTimeout(timeoutId)
      }
    }

    const onReady = () => {
      if (isVideoReady(video)) {
        cleanup()
        resolve()
      }
    }
    const onAbort = () => {
      cleanup()
      reject(signal?.reason)
    }

    video.addEventListener('loadeddata', onReady)
    video.addEventListener('canplay', onReady)
    signal?.addEventListener('abort', onAbort)

    timeoutId = setTimeout(() => {
      cleanup()
      reject(new Error(`Video did not become ready within ${timeoutMs}ms`))
    }, timeoutMs)
  })
}
