import {
  LandmarkerSession,
  type FrameImage,
  type Delegate,
  type Detection,
  type Landmarker,
} from '../mediapipe/landmarker-session'
import { PipelineProfiler, type StageTimings } from '../perf/pipeline-profiler'
import { solveHolistic, type HolisticResult } from '../solver/holistic-solver'
import type { RawLandmarks } from '../worker/protocol'

export interface FrameRequest {
  sessionId: number
  streamEpoch: number
  seq: number
  timestamp: number
  includeRaw: boolean
}
export interface TrackingEnvelope extends Pick<FrameRequest, 'sessionId' | 'streamEpoch' | 'seq'> {
  frame: HolisticResult
  counts: Record<keyof RawLandmarks, number>
  timings: StageTimings
  blendshapes?: Detection['blendshapes']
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
    this.profiler.begin('mediapipe')
    const detection = this.session.detect(image, request.timestamp)
    this.profiler.end('mediapipe')
    this.profiler.begin('solver')
    const frame = solveHolistic(detection)
    this.profiler.end('solver')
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
        blendshapes: detection.blendshapes,
      }),
    }
  }
}
