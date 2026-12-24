import { Quaternion, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { ArmTracker, solveArm } from './arm-tracker'

const lengths = { upper: 0.3, fore: 0.2 }
function reach(target: Vector3) {
  const arm = solveArm('right', target, new Vector3(0, -1, 0), lengths)!
  return fk(arm)
}

function fk(arm: NonNullable<ReturnType<typeof solveArm>>) {
  const q = new Quaternion(...arm.upper)
  const elbow = new Vector3(lengths.upper, 0, 0).applyQuaternion(q)
  const wrist = new Vector3(lengths.fore, 0, 0)
    .applyAxisAngle(new Vector3(0, 1, 0), arm.elbowFlex)
    .applyQuaternion(q).add(elbow)
  return { elbow, wrist }
}

it('preserves the wrist target in all three axes and bends toward the observed elbow', () => {
  const target = new Vector3(0.3, 0.1, -0.2)
  const { wrist, elbow } = reach(target)
  expect(wrist.distanceTo(target)).toBeLessThan(1e-6)
  expect(elbow.y).toBeLessThan(0)
})

it('points straight at a target beyond full reach', () => {
  const target = new Vector3(1, 2, -3)
  expect(reach(target).wrist.distanceTo(target.setLength(0.5))).toBeLessThan(1e-6)
})

it.each([[-80, true], [59, true], [61, false]] as const)(
  'accepts a %s° upper arm behind the image plane: %s', (degrees, accepted) => {
    const angle = degrees * Math.PI / 180
    const target = new Vector3(Math.cos(angle), 0, Math.sin(angle))
    expect(solveArm('right', target, target, lengths) !== null).toBe(accepted)
  },
)

it('keeps the palm outside the head without moving a reachable wrist on screen', () => {
  const tracker = new ArmTracker('right', lengths)
  const head = new Vector3(-0.15, 0.2, 0)
  const palm = new Vector3(0, 0.06, 0)
  const arm = tracker.sample({
    width: 1, visibility: 1,
    elbow: { x: -0.5, y: -0.1, z: 0 },
    hand: { x: -0.465, y: 0.434, z: 0 },
  }, 0, 500, {
    camera: new Vector3(-0.15, 0.14, -1), head, headRadius: 0.11, palm, handRadius: 0.06,
    chest: new Vector3(-0.15, 0, 0), waist: new Vector3(-0.15, -0.3, 0), torsoRadius: 0.08,
  })!
  const { wrist } = fk(arm)
  expect(Math.hypot(wrist.x + 0.15, wrist.y - 0.14)).toBeLessThan(1e-6)
  expect(wrist.z).toBeLessThanOrEqual(-0.17 + 1e-6)
  expect(wrist.add(palm).distanceTo(head)).toBeGreaterThanOrEqual(0.17 - 1e-6)
})

it('keeps the wrist on its camera ray when clearing the middle of the torso', () => {
  const camera = new Vector3(-0.3, 0.4, -1)
  const tracker = new ArmTracker('right', lengths)
  const arm = tracker.sample({
    width: 1, visibility: 1,
    elbow: { x: -0.5, y: -0.1, z: 0 },
    hand: { x: -0.465, y: -0.465, z: 0 },
  }, 0, 500, {
    camera, head: new Vector3(-0.15, 0.2, 0), headRadius: 0.11, palm: new Vector3(), handRadius: 0.06,
    chest: new Vector3(-0.15, 0, 0), waist: new Vector3(-0.15, -0.3, 0), torsoRadius: 0.08,
  })!
  const { wrist } = fk(arm)
  expect(Math.hypot(wrist.x + 0.15, wrist.z)).toBeGreaterThanOrEqual(0.14 - 1e-6)
  expect(wrist.sub(camera).angleTo(new Vector3(-0.15, -0.15, 0).sub(camera))).toBeLessThan(1e-6)
})

it('keeps the upper-arm twist while the elbow straightens', () => {
  const hint = new Vector3(0.2, -0.05, 0)
  const upper = (reached: number) =>
    new Quaternion(...solveArm('right', new Vector3(0.5 * reached, 0, 0), hint, lengths)!.upper)
  const steps = [0.999, 0.9999, 0.99995, 0.99999, 1, 1.1].map(upper)
  for (const [i, next] of steps.slice(1).entries()) {
    expect(steps[i].angleTo(next) * 180 / Math.PI).toBeLessThan(5)
  }
})
