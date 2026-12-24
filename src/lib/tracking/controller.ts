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
// A silent worker is stuck, except before its first result: then it may still be downloading 17 MB on a
// slow connection or compiling GPU shaders, and the main thread would only start over.
const SILENT_MS = 15_000
const FIRST_RESULT_MS = 120_000
// The engine drops a sequence number that it has passed, so a later pipeline must not reuse one.
let lastSeq = 0

type Submit = (video: HTMLVideoElement, frame: Omit<FrameRequest, 'seq'>) => Submission

export function startPipeline(landmarker: Landmarker, callbacks: Callbacks) {
  let submit: Submit | undefined
  let dispose: (() => void) | undefined

  function attempt(index: number, degradedReason?: string) {
    dispose?.()
    if (index >= ladder.length) {
      callbacks.error(degradedReason!)
      return
    }
    const [transport, delegate] = ladder[index]
    callbacks.status({ transport, delegate, landmarker, degradedReason })
    let active = true
    let ready = false
    let pending = false
    let answered = false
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
      const limit = answered ? SILENT_MS : FIRST_RESULT_MS
      timeout = setTimeout(() => fallback(`Worker silent for ${limit / 1000} seconds`, mainGPU), limit)
    }
    function receive(message: WorkerOutMessage) {
      if (!active) return
      clearTimeout(timeout)
      if (message.type === 'ready') {
        ready = true
        callbacks.ready()
      } else if (message.type === 'error') {
        pending = false
        if (!ready || ++failures >= 3) fallback(message.message)
      } else {
        pending = false
        failures = 0
        answered = true
        callbacks.result(message.envelope)
      }
    }
    submit = (video, frame) => {
      if (!ready) return 'inactive'
      if (pending) return 'busy'
      const request: FrameRequest = { ...frame, seq: ++lastSeq }
      pending = true
      if (worker) {
        const target = worker
        watch()
        async function sendFrame() {
          let bitmap: ImageBitmap
          try {
            bitmap = await createImageBitmap(video)
          } catch {
            clearTimeout(timeout)
            pending = false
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
    submit: ((video, frame) => submit?.(video, frame) ?? 'inactive') satisfies Submit,
    close() {
      dispose?.()
    },
  }
}
