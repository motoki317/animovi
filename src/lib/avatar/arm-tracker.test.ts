import { Quaternion, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { solveArm } from './arm-tracker'

const lengths = { upper: 0.3, fore: 0.2 }
function reach(target: Vector3) {
  const arm = solveArm('right', target, new Vector3(0, -1, 0), lengths)!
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
