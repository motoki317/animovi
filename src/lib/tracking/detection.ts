import type { Category, FaceLandmarkerResult, HolisticLandmarkerResult } from '@mediapipe/tasks-vision'

export interface RawLandmark {
  x: number
  y: number
  z: number
  visibility?: number
}

export interface RawLandmarks {
  pose?: RawLandmark[]
  leftHand?: RawLandmark[]
  rightHand?: RawLandmark[]
  face?: RawLandmark[]
}

export interface Detection {
  source: { width: number; height: number }
  blendshapes: Category[]
  face: RawLandmark[]
  pose: RawLandmark[]
  poseWorld: RawLandmark[]
  leftHand: RawLandmark[]
  rightHand: RawLandmark[]
}

export function detectionFromResult(
  result: FaceLandmarkerResult | HolisticLandmarkerResult,
  source: Detection['source'],
): Detection {
  const body = 'poseLandmarks' in result ? result : undefined
  return {
    source,
    blendshapes: result.faceBlendshapes[0]?.categories ?? [],
    face: result.faceLandmarks[0] ?? [],
    pose: body?.poseLandmarks[0] ?? [],
    poseWorld: body?.poseWorldLandmarks[0] ?? [],
    leftHand: body?.leftHandLandmarks[0] ?? [],
    rightHand: body?.rightHandLandmarks[0] ?? [],
  }
}
