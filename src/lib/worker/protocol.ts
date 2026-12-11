import type { Delegate, Landmarker } from '../mediapipe/landmarker-session'
import type { FrameRequest, TrackingEnvelope } from '../tracking/pipeline'

export type WorkerInMessage =
  | { type: 'init'; landmarker: Landmarker; delegate: Delegate }
  | ({ type: 'frame'; bitmap: ImageBitmap } & FrameRequest)

export type WorkerOutMessage =
  | { type: 'ready' }
  | { type: 'result'; envelope: TrackingEnvelope }
  | { type: 'error'; message: string }
