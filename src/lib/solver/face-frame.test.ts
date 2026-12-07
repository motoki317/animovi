import { expect, it } from 'vitest'
import { estimators } from '../estimation'
import type { Quat } from '../math/quaternion'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { loadFixture, replay } from '../test-utils/tracking-fixture'
import type { Detection } from '../mediapipe/landmarker-session'
import { observe } from '../estimation/observation'
import { solveFaceFrame } from './face-frame'

const solverAxes = new Quaternion(0, 1, 0, 0)

it.each(['test', 'test2'] as const)('matches the face matrix relative to the sight line: %s', (clip) => {
  const fixture = loadFixture(clip)
  const errors: number[] = []
  for (const f of replay(fixture)) {
    const detection: Detection = {
      ...emptyDetection(),
      source: f.source,
      face: f.face ?? [],
    }
    const { face } = solveFaceFrame(observe(detection))
    if (!f.face || !f.matrix) continue
    expect(face).not.toBeNull()
    // The matrix translation already encodes FaceLandmarker's 63° vertical FOV.
    const m = new Matrix4().fromArray(f.matrix)
    const sight = new Matrix4().lookAt(
      new Vector3(),
      new Vector3().setFromMatrixPosition(m),
      new Vector3(0, 1, 0),
    )
    const relative = new Quaternion()
      .setFromRotationMatrix(sight)
      .invert()
      .multiply(new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m)).normalize())
    const oracle = solverAxes.clone().multiply(relative).multiply(solverAxes.clone().invert())
    errors.push((oracle.angleTo(new Quaternion(...face!.rotation)) * 180) / Math.PI)
  }
  errors.sort((a, b) => a - b)
  const median = (errors[Math.floor((errors.length - 1) / 2)] + errors[Math.floor(errors.length / 2)]) / 2
  console.info(clip, {
    median,
    p95: errors[Math.ceil(errors.length * 0.95) - 1],
    coverage: [errors.length, fixture.frames.length],
  })
  expect(median).toBeLessThanOrEqual(5)
})

function emptyDetection(): Detection {
  return {
    source: { width: 640, height: 480 },
    face: [],
    pose: [],
    poseWorld: [],
    leftHand: [],
    rightHand: [],
    blendshapes: [],
  }
}

it('separates rotation from image position, distance and source aspect', () => {
  const initial = [...replay(loadFixture('test'))][0]
  const detection = { ...emptyDetection(), source: initial.source, face: initial.face! }
  const reference = solveFaceFrame(observe(detection)).face!
  const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 0.6)
  for (const { width, height } of [
    { width: 640, height: 480 },
    { width: 720, height: 1280 },
  ]) {
    const aspect = width / height,
      originalAspect = initial.source.width / initial.source.height
    const face = initial.face!.map(({ x, y, z }) => {
      const p = new Vector3((x - 0.5) * originalAspect, 0.5 - y, -z * originalAspect)
        .applyQuaternion(turn)
        .multiplyScalar(0.7)
      return { x: 0.62 + p.x / aspect, y: 0.71 - p.y, z: 0.1 - p.z / aspect }
    })
    const solved = solveFaceFrame(observe({ ...detection, source: { width, height }, face })).face!
    const expected = solverAxes
      .clone()
      .multiply(turn)
      .multiply(solverAxes.clone().invert())
      .multiply(new Quaternion(...reference.rotation))
    expect(expected.angleTo(new Quaternion(...solved.rotation))).toBeLessThan(1e-6)
  }
})

it('compares anchor and 3D eye span in source-height units', () => {
  const detection = emptyDetection()
  detection.source = { width: 1000, height: 500 }
  detection.face[33] = { x: 0.2, y: 0.4, z: 0.1 }
  detection.face[263] = { x: 0.5, y: 0.6, z: 0.2 }
  detection.face[168] = { x: 0.4, y: 0.3, z: 0 }
  const { face, placement } = solveFaceFrame(observe(detection))
  expect(face).toBeNull()
  expect(placement!.anchor.x).toBeCloseTo(-0.2)
  expect(placement!.anchor.y).toBeCloseTo(0.2)
  expect(placement!.scale).toBeCloseTo(Math.hypot(0.6, 0.2, 0.2))
  const delta = estimators.placement.relativeTo(
    { anchor: { x: 0.1, y: -0.1 }, scale: placement!.scale / 2 },
    placement!,
  )
  expect(delta.offset.x).toBeCloseTo(-0.3)
  expect(delta.offset.y).toBeCloseTo(0.3)
  expect(delta.distanceRatio).toBeCloseTo(2)
})

it('returns no rotation for collinear or absent basis landmarks', () => {
  const d = emptyDetection()
  expect(solveFaceFrame(observe(d))).toEqual({ face: null, placement: null })
  for (const id of [2, 10, 33, 263, 168]) d.face[id] = { x: id / 500, y: 0, z: 0 }
  expect(solveFaceFrame(observe(d)).face).toBeNull()
  d.face[33] = d.face[263]
  expect(solveFaceFrame(observe(d))).toEqual({ face: null, placement: null })
})

it('uses the selected estimators, keeps the raw scores, and uses both irises for gaze', () => {
  const d = emptyDetection()
  d.blendshapes = [{ categoryName: 'eyeBlinkRight', score: 0.32, index: 1, displayName: '' }]
  const selected = {
    headPose: { estimate: (): Quat => [1, 0, 0, 0] },
    placement: { ...estimators.placement, sample: () => ({ anchor: { x: 1, y: 2 }, scale: 3 }) },
  }
  const expected = {
    face: { rotation: [1, 0, 0, 0], gaze: { x: 0, y: 0 }, blendshapes: { eyeBlinkRight: 0.32 } },
    placement: { anchor: { x: 1, y: 2 }, scale: 3 },
  }
  expect(solveFaceFrame(observe(d), selected)).toEqual(expected)
  for (const id of [33, 362, 386, 159]) d.face[id] = { x: 0.2, y: 0.2, z: 0 }
  for (const id of [263, 133, 374, 145]) d.face[id] = { x: 0.8, y: 0.8, z: 0 }
  d.face[473] = { x: 0.2, y: 0.8, z: 0 }
  d.face[468] = { x: 0.65, y: 0.65, z: 0 }
  const gaze = solveFaceFrame(observe(d), selected).face!.gaze
  expect(gaze.x).toBeCloseTo(-0.25)
  expect(gaze.y).toBeCloseTo(-0.75)
})
