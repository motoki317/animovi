// MediaPipe reports no camera azimuth or elevation relative to the subject.
import { length, sub } from '../math/vector'
import { faceAnchorPlacement } from './placement'
import type { Observation } from './observation'

export interface ViewSample {
  shoulderWidth: number
  shoulderToFaceY: number
  shoulderDepthRatio: number | null
  shoulderVisibility: number
}
export interface ViewpointEstimator {
  sample(obs: Observation): ViewSample | null
  relativeTo(
    neutral: ViewSample,
    sample: ViewSample,
  ): { azimuth: number; elevation: number; confidence: number }
}
export const shoulderCues: ViewpointEstimator = {
  sample(obs) {
    const placement = faceAnchorPlacement.sample(obs)
    const left = obs.pose[11],
      right = obs.pose[12]
    if (!placement || !left || !right) return null
    const lWorld = obs.poseWorld[11],
      rWorld = obs.poseWorld[12]
    const world = lWorld && rWorld && sub(rWorld, lWorld)
    const span = world && length(world)
    return {
      shoulderWidth: Math.hypot(left.x - right.x, left.y - right.y) / placement.scale,
      shoulderToFaceY: ((left.y + right.y) / 2 - placement.anchor.y) / placement.scale,
      shoulderDepthRatio: span ? world.z / span : null,
      shoulderVisibility: Math.min(left.visibility ?? 0, right.visibility ?? 0),
    }
  },
  relativeTo: () => ({ azimuth: 0, elevation: 0, confidence: 0 }),
}
