import { observe } from '../estimation/observation'
import { estimators } from '../estimation'
import type { ViewSample } from '../estimation/viewpoint'
import { solveFaceFrame, type FaceFrame } from '../solver/face-frame'
import { solveBodyFrame, type BodyFrame } from '../solver/body-frame'
import type { Detection } from './detection'

export interface TrackingFrame extends BodyFrame, FaceFrame {
  timestamp: number
  source: { width: number; height: number }
  view: ViewSample | null
}

export function trackingFrameFromDetection(detection: Detection, timestamp: number): TrackingFrame {
  const obs = observe(detection)
  return {
    timestamp,
    source: obs.source,
    ...solveFaceFrame(obs),
    ...solveBodyFrame(obs),
    view: estimators.viewpoint.sample(obs),
  }
}
