import { TrackingPipeline } from '../tracking/pipeline'
import type { WorkerInMessage, WorkerOutMessage } from './protocol'

export function workerEndpoint(post: (message: WorkerOutMessage) => void) {
  let pipeline: TrackingPipeline
  return async (message: WorkerInMessage) => {
    try {
      if (message.type === 'init') {
        pipeline = await TrackingPipeline.open(message.landmarker, message.delegate)
        post({ type: 'ready' })
      } else {
        post({ type: 'result', envelope: pipeline.process(message.bitmap, message) })
      }
    } catch (error) {
      post({ type: 'error', message: error instanceof Error ? error.message : String(error) })
    } finally {
      if (message.type === 'frame') message.bitmap.close()
    }
  }
}

const receive = workerEndpoint((message) => self.postMessage(message))
self.onmessage = (event: MessageEvent<WorkerInMessage>) => {
  void receive(event.data)
}
