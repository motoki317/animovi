import { FilesetResolver, FaceLandmarker, HolisticLandmarker, type Category } from '@mediapipe/tasks-vision'
import type { RawLandmark } from '../worker/protocol'
import { WASM_BASE_PATH, FACE_MODEL_PATH, HOLISTIC_MODEL_PATH } from './constants'

export type Landmarker = 'face' | 'holistic'
export type Delegate = 'GPU' | 'CPU'
export type FrameImage = HTMLVideoElement | ImageBitmap
export interface Detection {
  source: { width: number; height: number }
  blendshapes: Category[]
  face: RawLandmark[]
  pose: RawLandmark[]
  poseWorld: RawLandmark[]
  leftHand: RawLandmark[]
  rightHand: RawLandmark[]
}

export class LandmarkerSession {
  private detector?: FaceLandmarker | HolisticLandmarker
  constructor(
    private mode: Landmarker,
    private delegate: Delegate,
  ) {}

  async initialize() {
    const vision = await FilesetResolver.forVisionTasks(WASM_BASE_PATH)
    const baseOptions = {
      delegate: this.delegate,
      modelAssetPath: this.mode === 'face' ? FACE_MODEL_PATH : HOLISTIC_MODEL_PATH,
    }
    const options = { baseOptions, runningMode: 'VIDEO' as const, outputFaceBlendshapes: true }
    this.detector =
      this.mode === 'face'
        ? await FaceLandmarker.createFromOptions(vision, options)
        : await HolisticLandmarker.createFromOptions(vision, options)
  }

  detect(image: FrameImage, timestamp: number): Detection {
    if (!this.detector) throw new Error('Landmarker not initialized')
    const result = this.detector.detectForVideo(image, timestamp)
    const body = 'poseLandmarks' in result ? result : undefined
    return {
      source:
        'videoWidth' in image
          ? { width: image.videoWidth, height: image.videoHeight }
          : { width: image.width, height: image.height },
      blendshapes: result.faceBlendshapes[0]?.categories ?? [],
      face: result.faceLandmarks[0] ?? [],
      pose: body?.poseLandmarks[0] ?? [],
      poseWorld: body?.poseWorldLandmarks[0] ?? [],
      leftHand: body?.leftHandLandmarks[0] ?? [],
      rightHand: body?.rightHandLandmarks[0] ?? [],
    }
  }

  dispose() {
    this.detector?.close()
    this.detector = undefined
  }
}
