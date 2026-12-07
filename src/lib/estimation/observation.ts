// MediaPipe normalizes x and z by image width but y by height. Geometry needs one unit on all three axes.
import type { Detection } from '../mediapipe/landmarker-session'
import type { RawLandmark } from '../worker/protocol'

/** Source-height units, centered in the image: +x right, +y up, +z toward the camera. */
export type FaceObservation = readonly RawLandmark[]

export function observe(detection: Detection) {
  const { source, poseWorld, blendshapes } = detection
  const aspect = source.width / source.height
  const image = (points: RawLandmark[]) =>
    points.map(({ x, y, z, visibility }) => ({
      x: (x - 0.5) * aspect,
      y: 0.5 - y,
      z: -z * aspect,
      visibility,
    }))
  return {
    source,
    face: image(detection.face),
    pose: image(detection.pose),
    poseWorld,
    leftHand: image(detection.leftHand),
    rightHand: image(detection.rightHand),
    blendshapes: Object.fromEntries<number>(blendshapes.map((c) => [c.categoryName, c.score])),
  }
}
export type Observation = ReturnType<typeof observe>
