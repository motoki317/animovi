import {
  LandmarkerSession,
  type FrameImage,
  type Delegate,
  type Landmarker,
} from '../mediapipe/landmarker-session'
import { observe } from '../estimation/observation'
import type { Detection, RawLandmarks } from './detection'
import { trackingFrameFromDetection, type TrackingFrame } from './tracking-frame'

export interface FrameRequest {
  streamEpoch: number
  seq: number
  timestamp: number
  includeRaw: boolean
}
export interface TrackingEnvelope extends Pick<FrameRequest, 'streamEpoch' | 'seq'> {
  frame: TrackingFrame
  counts: Record<'face' | 'pose' | 'leftHand' | 'rightHand', number>
  /** Milliseconds. */
  timings: { frame: number; mediapipe: number; solver: number }
  /** Converted by observe(), so that an arm keeps its angle in a wide image. */
  raw?: RawLandmarks
}

function rawLandmarks(detection: Detection): RawLandmarks {
  const { pose, leftHand, rightHand } = observe(detection)
  return { pose, leftHand, rightHand }
}

export class TrackingPipeline {
  private constructor(private session: LandmarkerSession) {}

  static async open(mode: Landmarker, delegate: Delegate) {
    const session = new LandmarkerSession(mode, delegate)
    await session.initialize()
    return new TrackingPipeline(session)
  }

  close() {
    this.session.dispose()
  }

  process(image: FrameImage, { timestamp, includeRaw, seq, streamEpoch }: FrameRequest): TrackingEnvelope {
    const start = performance.now()
    const detection = this.session.detect(image, timestamp)
    const detected = performance.now()
    const frame = trackingFrameFromDetection(detection, timestamp)
    const solved = performance.now()
    const { face, pose, leftHand, rightHand } = detection
    return {
      seq,
      streamEpoch,
      frame,
      timings: { frame: solved - start, mediapipe: detected - start, solver: solved - detected },
      counts: {
        face: face.length,
        pose: pose.length,
        leftHand: leftHand.length,
        rightHand: rightHand.length,
      },
      ...(includeRaw && { raw: rawLandmarks(detection) }),
    }
  }
}
