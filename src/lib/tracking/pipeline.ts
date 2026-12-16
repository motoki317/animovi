import {
  LandmarkerSession,
  type FrameImage,
  type Delegate,
  type Landmarker,
} from '../mediapipe/landmarker-session'
import { PipelineProfiler, type StageTimings } from '../perf/pipeline-profiler'
import type { RawLandmarks } from './detection'
import { trackingFrameFromDetection, type TrackingFrame } from './tracking-frame'

export interface FrameRequest {
  sessionId: number
  streamEpoch: number
  seq: number
  timestamp: number
  includeRaw: boolean
}
export interface TrackingEnvelope extends Pick<FrameRequest, 'sessionId' | 'streamEpoch' | 'seq'> {
  frame: TrackingFrame
  counts: Record<keyof RawLandmarks, number>
  timings: StageTimings
  raw?: RawLandmarks
}

export class TrackingPipeline {
  private profiler = new PipelineProfiler(60)
  private constructor(private session: LandmarkerSession) {}

  static async open(mode: Landmarker, delegate: Delegate) {
    const session = new LandmarkerSession(mode, delegate)
    await session.initialize()
    return new TrackingPipeline(session)
  }

  close() {
    this.session.dispose()
  }

  process(image: FrameImage, request: FrameRequest): TrackingEnvelope {
    this.profiler.begin('frame')
    this.profiler.begin('mediapipe')
    const detection = this.session.detect(image, request.timestamp)
    this.profiler.end('mediapipe')
    this.profiler.begin('solver')
    const frame = trackingFrameFromDetection(detection, request.timestamp)
    this.profiler.end('solver')
    this.profiler.end('frame')
    const { face, pose, leftHand, rightHand } = detection
    const { sessionId, seq, streamEpoch } = request
    return {
      sessionId,
      seq,
      streamEpoch,
      frame,
      timings: this.profiler.getTimings(),
      counts: {
        face: face.length,
        pose: pose.length,
        leftHand: leftHand.length,
        rightHand: rightHand.length,
      },
      ...(request.includeRaw && {
        raw: { face, pose, leftHand, rightHand },
      }),
    }
  }
}
