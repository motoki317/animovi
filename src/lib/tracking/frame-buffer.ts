import type { ViewSample } from '../estimation/viewpoint'
import type { BodyFrame } from '../solver/body-frame'
import type { FaceFrame } from '../solver/face-frame'
import type { TrackingEnvelope } from './pipeline'

export interface TrackingFrame extends BodyFrame, FaceFrame {
  timestamp: number
  source: { width: number; height: number }
  view: ViewSample | null
}

type Envelope = Omit<TrackingEnvelope, 'frame'> & { frame: TrackingFrame }

export class TrackingFrameBuffer {
  private current: Envelope | null = null

  publish(envelope: Envelope) {
    this.current = envelope
  }

  latest() {
    return this.current
  }
}
