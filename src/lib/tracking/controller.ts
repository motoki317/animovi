import type { Delegate, Landmarker } from '../mediapipe/landmarker-session'
import type { WorkerInMessage, WorkerOutMessage } from '../worker/protocol'
import { TrackingPipeline, type FrameRequest, type TrackingEnvelope } from './pipeline'

export interface PipelineStatus {
  transport: 'worker' | 'main'
  delegate: Delegate
  landmarker: Landmarker
  degradedReason?: string
}
interface Callbacks {
  status(status: PipelineStatus): void
  ready(): void
  error(reason: string): void
  result(envelope: TrackingEnvelope): void
}
type Submission = 'accepted' | 'busy' | 'inactive'
const ladder = [
  ['worker', 'GPU'],
  ['worker', 'CPU'],
  ['main', 'GPU'],
  ['main', 'CPU'],
] as const
const mainGPU = ladder.findIndex(([transport]) => transport === 'main')
let nextId = 0

export function startPipeline(landmarker: Landmarker, streamEpoch: number, callbacks: Callbacks, sequence = { current: 0 }) {
  let submit:
    ((video: HTMLVideoElement, timestamp: number, includeRaw: boolean) => Submission) | undefined
  let dispose: (() => void) | undefined

  function attempt(index: number, degradedReason?: string) {
    dispose?.()
    if (index >= ladder.length) {
      callbacks.error(degradedReason!)
      return
    }
    const [transport, delegate] = ladder[index]
    callbacks.status({ transport, delegate, landmarker, degradedReason })
    const sessionId = ++nextId
    let active = true
    let ready = false
    let pending: FrameRequest | undefined
    let failures = 0
    let worker: Worker | undefined
    let pipeline: TrackingPipeline | undefined
    let timeout: ReturnType<typeof setTimeout> | undefined
    dispose = () => {
      if (!active) return
      active = false
      clearTimeout(timeout)
      worker?.terminate()
      pipeline?.close()
      submit = undefined
    }
    const fallback = (error: unknown, next = index + 1) => {
      if (active) attempt(next, error instanceof Error ? error.message : String(error))
    }
    const watch = () => {
      timeout = setTimeout(() => fallback('Worker silent for 15 seconds', mainGPU), 15000)
    }
    function receive(message: WorkerOutMessage) {
      if (!active) return
      if (
        message.type === 'result' &&
        (!pending ||
          message.envelope.sessionId !== pending.sessionId ||
          message.envelope.streamEpoch !== pending.streamEpoch ||
          message.envelope.seq !== pending.seq)
      ) {
        return
      }
      clearTimeout(timeout)
      if (message.type === 'ready') {
        ready = true
        callbacks.ready()
      } else if (message.type === 'error') {
        pending = undefined
        if (!ready || ++failures >= 3) fallback(message.message)
      } else {
        pending = undefined
        failures = 0
        callbacks.result(message.envelope)
      }
    }
    submit = (video, timestamp, includeRaw) => {
      if (!ready) return 'inactive'
      if (pending) return 'busy'
      const request: FrameRequest = { sessionId, streamEpoch, seq: ++sequence.current, timestamp, includeRaw }
      pending = request
      if (worker) {
        const target = worker
        watch()
        async function sendFrame() {
          let bitmap: ImageBitmap
          try {
            bitmap = await createImageBitmap(video)
          } catch {
            clearTimeout(timeout)
            pending = undefined
            return
          }
          if (!active) {
            bitmap.close()
            return
          }
          try {
            target.postMessage({ type: 'frame', bitmap, ...request } satisfies WorkerInMessage, [
              bitmap,
            ])
          } catch (error) {
            bitmap.close()
            fallback(error, mainGPU)
          }
        }
        void sendFrame()
      } else {
        let message: WorkerOutMessage
        try {
          message = { type: 'result', envelope: pipeline!.process(video, request) }
        } catch (error) {
          message = { type: 'error', message: error instanceof Error ? error.message : String(error) }
        }
        receive(message)
      }
      return 'accepted'
    }
    if (transport === 'worker') {
      try {
        worker = new Worker(new URL('../worker/tracking.worker.ts', import.meta.url), {
          type: 'module',
        })
        worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => receive(event.data)
        worker.onerror = (event) =>
          fallback(event?.message || 'Worker failed', ready ? mainGPU : index + 1)
        watch()
        worker.postMessage({ type: 'init', landmarker, delegate } satisfies WorkerInMessage)
      } catch (error) {
        fallback(error)
      }
    } else {
      TrackingPipeline.open(landmarker, delegate).then((direct) => {
        if (!active) {
          direct.close()
          return
        }
        pipeline = direct
        receive({ type: 'ready' })
      }, fallback)
    }
  }
  attempt(0)
  return {
    submit(video: HTMLVideoElement, timestamp: number, includeRaw: boolean): Submission {
      return submit?.(video, timestamp, includeRaw) ?? 'inactive'
    },
    close() {
      dispose?.()
    },
  }
}
