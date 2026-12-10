// @vitest-environment node
import { resolve } from 'node:path'
import { rolldown } from 'rolldown'
import { expect, it } from 'vitest'
import { detectionFromResult } from './detection'

const source = { width: 640, height: 480 }
const points = (x: number) => [{ x, y: 0, z: 0, visibility: 1 }]
const categories = [{ categoryName: 'jawOpen', displayName: '', index: 0, score: 0.5 }]
const face = {
  faceLandmarks: [points(0), points(1)],
  faceBlendshapes: [{ headName: '', headIndex: 0, categories }],
  facialTransformationMatrixes: [],
}

it('keeps the first face and leaves body channels empty for a face landmarker', () => {
  expect(detectionFromResult(face, source)).toEqual({
    source, blendshapes: categories, face: points(0), pose: [], poseWorld: [], leftHand: [], rightHand: [],
  })
})

it('keeps image-space hands and both pose coordinate systems for a holistic landmarker', () => {
  const result = {
    ...face, poseLandmarks: [points(2)], poseWorldLandmarks: [points(3)], poseSegmentationMasks: [],
    leftHandLandmarks: [points(4)], rightHandLandmarks: [points(5)],
    leftHandWorldLandmarks: [], rightHandWorldLandmarks: [],
  }
  expect(detectionFromResult(result, source)).toEqual({
    source, blendshapes: categories, face: points(0), pose: points(2), poseWorld: points(3),
    leftHand: points(4), rightHand: points(5),
  })
})

it.each(['detection', 'tracking-frame'])('bundles %s without MediaPipe or browser globals', async name => {
  await using bundle = await rolldown({ input: resolve(import.meta.dirname, `${name}.ts`) })
  const { output: [chunk] } = await bundle.generate({ format: 'es' })
  expect(chunk.imports).toEqual([])
  expect(Object.keys(chunk.modules).join('\n')).not.toContain('@mediapipe/tasks-vision')
  expect(chunk.code).not.toMatch(/\b(FilesetResolver|createFromOptions|window|document|navigator)\b/)
})
