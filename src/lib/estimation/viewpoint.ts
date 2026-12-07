// MediaPipe reports no camera azimuth or elevation relative to the subject.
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
export const noViewpoint: ViewpointEstimator = {
  sample: () => null,
  relativeTo: () => ({ azimuth: 0, elevation: 0, confidence: 0 }),
}
