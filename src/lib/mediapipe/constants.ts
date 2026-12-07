import mediapipe from '../../../node_modules/@mediapipe/tasks-vision/package.json' with { type: 'json' }

export const WASM_BASE_PATH =
  `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${mediapipe.version}/wasm`

export const HOLISTIC_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/holistic_landmarker/holistic_landmarker/float16/1/holistic_landmarker.task'

export const FACE_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
