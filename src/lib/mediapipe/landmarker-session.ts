import { FilesetResolver, FaceLandmarker, HolisticLandmarker } from '@mediapipe/tasks-vision'
import { detectionFromResult, type Detection } from '../tracking/detection'
import { WASM_BASE_PATH, FACE_MODEL_PATH, HOLISTIC_MODEL_PATH } from './constants'

export type { Detection } from '../tracking/detection'

export type Landmarker = 'face' | 'holistic'
export type Delegate = 'GPU' | 'CPU'
export type FrameImage = HTMLVideoElement | ImageBitmap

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
    const source =
      'videoWidth' in image
        ? { width: image.videoWidth, height: image.videoHeight }
        : { width: image.width, height: image.height }
    return detectionFromResult(result, source)
  }

  dispose() {
    this.detector?.close()
    this.detector = undefined
  }
}
