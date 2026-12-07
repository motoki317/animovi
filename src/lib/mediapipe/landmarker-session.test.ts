import { expect, it, vi } from 'vitest'
import { LandmarkerSession } from './landmarker-session'
import { FACE_MODEL_PATH, HOLISTIC_MODEL_PATH } from './constants'
const mocks = vi.hoisted(() => ({ face: vi.fn(), holistic: vi.fn() }))
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: vi.fn(async () => ({})) },
  FaceLandmarker: { createFromOptions: mocks.face },
  HolisticLandmarker: { createFromOptions: mocks.holistic },
}))

it.each(['face', 'holistic'] as const)(
  'normalizes %s detections, preserving source size and world coordinates',
  async (mode) => {
    const landmark = { x: 0.3, y: 0.5, z: 0.2, visibility: 0.95 }
    const categories = [{ categoryName: 'jawOpen', score: 0.8, index: 25, displayName: '' }]
    const result = {
      faceLandmarks: [[landmark]],
      faceBlendshapes: [{ categories }],
      ...(mode === 'holistic' && {
        poseLandmarks: [[landmark]],
        poseWorldLandmarks: [[{ ...landmark, z: -2 }]],
        leftHandLandmarks: [],
        rightHandLandmarks: [],
      }),
    }
    const detectForVideo = vi.fn().mockReturnValue(result),
      close = vi.fn()
    mocks[mode].mockResolvedValue({ detectForVideo, close })
    const session = new LandmarkerSession(mode, 'CPU')
    await session.initialize()
    expect(mocks[mode]).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        baseOptions: {
          modelAssetPath: mode === 'face' ? FACE_MODEL_PATH : HOLISTIC_MODEL_PATH,
          delegate: 'CPU',
        },
        outputFaceBlendshapes: true,
      }),
    )
    const image = {
      videoWidth: 1280,
      videoHeight: 720,
      width: 240,
      height: 135,
    } as HTMLVideoElement
    expect(session.detect(image, 700)).toEqual({
      source: { width: 1280, height: 720 },
      face: [landmark],
      blendshapes: categories,
      pose: mode === 'face' ? [] : [landmark],
      poseWorld: mode === 'face' ? [] : [{ ...landmark, z: -2 }],
      leftHand: [],
      rightHand: [],
    })
    expect(detectForVideo).toHaveBeenCalledWith(image, 700)
    detectForVideo.mockReturnValueOnce({ ...result, faceLandmarks: [], faceBlendshapes: [] })
    expect(session.detect(image, 701).blendshapes).toEqual([])
    detectForVideo.mockImplementationOnce(() => {
      throw new Error('graph failure')
    })
    expect(() => session.detect(image, 701)).toThrow('graph failure')
    session.dispose()
    expect(close).toHaveBeenCalledOnce()
  },
)
