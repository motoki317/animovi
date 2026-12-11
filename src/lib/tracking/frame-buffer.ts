import type { TrackingEnvelope } from './pipeline'

export class TrackingFrameBuffer {
  private current: TrackingEnvelope | null = null

  publish(envelope: TrackingEnvelope) {
    this.current = envelope
  }

  latest() {
    return this.current
  }
}
