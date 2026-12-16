import type { ArmVolumes } from './body-volumes'
import { clamp } from 'three/src/math/MathUtils.js'
import { Quaternion } from 'three/src/math/Quaternion.js'
import { Vector3 } from 'three/src/math/Vector3.js'
import { OneEuro } from '../math/one-euro'
import { rotationFromTwoPairs } from '../math/quaternion'
import type { ArmMeasurement } from '../solver/body-frame'
import type { HandSide } from '../solver/hand-solver'

// Raised hands in the recordings need up to 2.63 radians; keep a margin without folding the arm flat.
const MAX_FLEX = 2.7
const MAX_BACKWARD_Z = Math.sin(Math.PI / 3)
// Adult upper-arm and forearm (elbow to wrist) lengths over shoulder width, used until longer on-screen segments are seen.
const human = { upper: 0.8, fore: 0.75 }

export function solveArm(side: HandSide, target: Vector3, hint: Vector3, { upper: a, fore: b }: typeof human) {
  const sign = side === 'left' ? -1 : 1
  const rest = new Vector3(sign, 0, 0)
  const minReach = Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(MAX_FLEX))
  const d = clamp(target.length(), minReach, a + b)
  const axis = target.lengthSq() ? target.clone().normalize() : rest.clone()
  const bend = hint.clone().addScaledVector(axis, -hint.dot(axis))
  if (bend.lengthSq() < 1e-12) {
    if (Math.abs(axis.y) < 0.9) bend.set(0, -1, 0)
    else bend.set(0, 0, -1)
    bend.addScaledVector(axis, -bend.dot(axis))
  }
  const along = (a * a - b * b + d * d) / (2 * d)
  const elbow = bend.setLength(Math.sqrt(Math.max(0, a * a - along * along))).addScaledVector(axis, along)
  const forearmAxis = axis.multiplyScalar(d).sub(elbow).normalize()
  const upperAxis = elbow.normalize()
  if (upperAxis.z > MAX_BACKWARD_Z) return null
  const hinge = new Vector3().crossVectors(upperAxis, forearmAxis)
  // A nearly straight or folded elbow does not give a reliable upper-arm twist.
  const upper = hinge.length() < 0.01
    ? new Quaternion().setFromUnitVectors(rest, upperAxis).toArray()
    : rotationFromTwoPairs(rest, { x: 0, y: sign, z: 0 }, upperAxis, hinge.normalize())
  return { upper, elbowFlex: upperAxis.angleTo(forearmAxis) }
}

// Approach the longest projection slowly so an isolated spike decays back to the prior.
function refine(length: number, prior: number, projection: number, dt: number) {
  return Math.max(prior, length + clamp(projection - length, -0.005 * dt, Math.min(0.01, 0.05 * dt)))
}

const depth = (length: number, projection: number, z: number) =>
  Math.sign(z) * Math.sqrt(Math.max(0, length * length - projection * projection))

class PointFilter {
  private x: OneEuro
  private y: OneEuro
  private z = new OneEuro(0.15, 0.02)

  constructor(cutoff: number, beta: number) {
    this.x = new OneEuro(cutoff, beta)
    this.y = new OneEuro(cutoff, beta)
  }

  sample(v: Vector3, dt: number) {
    return new Vector3(this.x.sample(v.x, dt), this.y.sample(v.y, dt), this.z.sample(v.z, dt))
  }
}

function clearance(target: Vector3, ray: Vector3, body: ArmVolumes) {
  const palm = target.clone().add(body.palm)
  // A tangent in squared screen distance bounds the sphere without its infinite slope at the silhouette.
  function extent(center: Vector3, radius: number, end?: Vector3) {
    const delta = center.clone().sub(palm)
    const along = delta.dot(ray)
    const screen = delta.addScaledVector(ray, -along)
    const axis = end?.clone().sub(center)
    const slope = axis?.dot(ray) ?? 0
    axis?.addScaledVector(ray, -slope)
    // On a tilted capsule the near and far limits can come from different points on the axis.
    const limit = (sign: number) => {
      const t = axis ? clamp((sign * slope * radius - screen.dot(axis)) / Math.max(axis.lengthSq(), Number.EPSILON), 0, 1) : 0
      const d2 = axis ? screen.clone().addScaledVector(axis, t).lengthSq() : screen.lengthSq()
      return sign * (along + t * slope) + radius - d2 / (2 * radius)
    }
    return limit(-1) > 0 ? limit(1) : 0
  }
  const radius = body.handRadius + (body.reachError ?? 0)
  return Math.max(0, extent(body.head, body.headRadius + radius), extent(body.chest, body.torsoRadius + radius, body.waist))
}

export class ArmTracker {
  private push = 0
  private time = -Infinity
  private lengths = { ...human }
  // At 10 Hz, follow the wrist faster than the noisier elbow hint and reconstructed depth.
  private target = new PointFilter(0.6, 0.62)
  private hint = new PointFilter(0.3, 0.05)

  constructor(private side: HandSide, private avatar = human) {}

  reset() {
    this.time = -Infinity
    this.lengths = { ...human }
  }

  sample({ elbow, hand, width }: ArmMeasurement, time: number, gapMs: number, body?: ArmVolumes) {
    const elapsed = time - this.time
    const dt = elapsed > gapMs ? 0 : elapsed / 1000
    this.time = time
    const u = Math.hypot(elbow.x, elbow.y) / width
    const f = Math.hypot(hand.x - elbow.x, hand.y - elbow.y) / width
    const upper = this.lengths.upper = refine(this.lengths.upper, human.upper, u, dt)
    const fore = this.lengths.fore = refine(this.lengths.fore, human.fore, f, dt)
    const z = depth(upper, u, elbow.z)
    // Fade depth near full projection so the noisy depth sign cannot tip a raised forearm forward.
    const foreZ = depth(fore, f, hand.z - elbow.z) * Math.max(0, 1 - (f / fore) ** 2)
    const wrist = new Vector3(hand.x / width, hand.y / width, z + foreZ)
    const target = this.target.sample(wrist.divideScalar(upper + fore), dt)
    const hint = this.hint.sample(new Vector3(elbow.x / width, elbow.y / width, z), dt)
    target.multiplyScalar(this.avatar.upper + this.avatar.fore)
    if (body) {
      const ray = body.camera?.clone().sub(target).normalize() ?? new Vector3(0, 0, -1)
      // Delayed contact would let the palm sink in. A two-sample release at 10 Hz prevents snap-back.
      this.push = Math.max(clearance(target, ray, body), dt ? this.push * Math.exp(-dt / 0.2) : 0)
      target.addScaledVector(ray, this.push)
    }
    return solveArm(this.side, target, hint, this.avatar)
  }
}
