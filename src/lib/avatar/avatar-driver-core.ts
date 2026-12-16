import { ArmTracker } from './arm-tracker'
import { armLengths, type RestPose } from './rest-metrics'
import { Euler } from 'three/src/math/Euler.js'
import { clamp } from 'three/src/math/MathUtils.js'
import { Quaternion } from 'three/src/math/Quaternion.js'
import { Vector3 } from 'three/src/math/Vector3.js'
import { lerpScalar, responseTime, slerpRotation, timeAlpha } from '../math/exponential-smoother'
import { headingLeanToQuat } from '../math/quaternion'
import { selectFace, type FaceSample } from '../tracking/ifacialmocap'
import type { TrackingFrame } from '../tracking/tracking-frame'
import { ExpressionRouterCore, type Bindings } from './expression-router-core'

const SPINE_YAW_GAIN = 0.5
const SPINE_YAW_CLAMP = Math.PI / 4
const rest = new Quaternion()
const fast = responseTime(0.9)
const xAxis = new Vector3(1, 0, 0)
const sides = ['left', 'right'] as const

// A hand drops out of a few detections while still in view, so only a longer absence rests its arm.
const holdMs = 500
// Exponential decay never reaches 0, so snap to 0 below this weight to stop counting a released target as tracked.
const releasedWeight = 1e-3

type Held<T> = {
  raw: T
  time: number
  filtered: T
  weight: number
  active: boolean
}

class HeldTargets<T> extends Map<string, Held<T>> {
  constructor(private interpolate: (from: T, to: T, t: number) => T) {
    super()
  }

  sample(key: string, raw: T, time: number) {
    const previous = this.get(key)
    this.set(key, {
      raw,
      time,
      filtered: previous?.weight ? previous.filtered : raw,
      weight: previous?.weight ?? 0,
      active: true,
    })
  }

  release(key: string, time: number) {
    const c = this.get(key)
    if (c && time - c.time > holdMs) c.active = false
  }

  advance(alpha: number, enabled: (key: string) => boolean) {
    for (const [key, c] of this) {
      c.active &&= enabled(key)
      const weight = lerpScalar(c.weight, +c.active, alpha)
      // During acquisition the sample contributes alpha of the final weighted pose.
      if (c.active && weight) c.filtered = this.interpolate(c.filtered, c.raw, alpha / weight)
      c.weight = c.active || weight > releasedWeight ? weight : 0
    }
  }
}

class FaceTargets {
  readonly rotations = new HeldTargets(slerpRotation)
  private gaze = new HeldTargets(lerpScalar)
  private scores = new HeldTargets(lerpScalar)
  private seen = false

  sample({ face, timestamp }: FaceSample, enabled: boolean, replaceMissing: boolean) {
    this.seen = enabled && !!face
    if (!face || !enabled) return
    this.rotations.sample('head', new Quaternion(...face.rotation), timestamp)
    this.gaze.sample('x', face.gaze.x, timestamp)
    this.gaze.sample('y', face.gaze.y, timestamp)
    if (replaceMissing) {
      for (const key of this.scores.keys()) if (!(key in face.blendshapes)) this.scores.delete(key)
    }
    for (const [name, value] of Object.entries(face.blendshapes)) this.scores.sample(name, value, timestamp)
  }

  advance(now: number, alpha: number, faceAlpha: number, enabled: boolean) {
    this.rotations.advance(alpha, () => enabled)
    this.gaze.advance(faceAlpha, () => enabled)
    this.scores.advance(faceAlpha, () => enabled)
    // Capturing the front needs a face that tracking still sees, not one held through a dropout.
    if (!enabled || now - (this.rotations.get('head')?.time ?? -Infinity) >= 1000) this.seen = false
  }

  get detectedHead() {
    return this.seen ? this.rotations.get('head')!.filtered.clone() : null
  }

  expressionInput() {
    const axis = (key: string) => {
      const c = this.gaze.get(key)
      return c ? c.filtered * c.weight : 0
    }
    const blendshapes: Record<string, number> = {}
    for (const [key, c] of this.scores) if (c.weight) blendshapes[key] = c.weight * c.filtered
    return { blendshapes, gaze: { x: axis('x'), y: axis('y') }, active: !!this.gaze.get('x')?.weight }
  }
}

const rotation = (x: number, y: number, z: number) =>
  new Quaternion().setFromEuler(new Euler(x, y, z, 'ZYX'))

const ARMS_DOWN_ROLL = Math.PI / 2.5
const armsDown = {
  left: rotation(0, 0, ARMS_DOWN_ROLL),
  right: rotation(0, 0, -ARMS_DOWN_ROLL),
}

export interface DriverSettings {
  headFront?: Quaternion
  smoothing: number
  parts: { face: boolean; torso: boolean; arms: boolean; hands: boolean }
}

export class AvatarDriverCore {
  readonly expressions: ExpressionRouterCore
  private slots: Map<string, number>
  private raw: (Quaternion | undefined)[]
  private filtered: (Quaternion | undefined)[]
  private webcamFace = new FaceTargets()
  private phone?: { sample: FaceSample; targets: FaceTargets }
  private pending?: TrackingFrame
  private webcam?: FaceSample
  private seq = -Infinity
  private rotations = new HeldTargets(slerpRotation)
  private values = new HeldTargets(lerpScalar)

  private arms: Record<typeof sides[number], ArmTracker>

  /** Present bone names define the slot order for the lifetime of the rig. */
  constructor(bones: readonly string[], bindings: Bindings, pose?: RestPose) {
    this.arms = {
      left: new ArmTracker('left', armLengths(pose, 'left')),
      right: new ArmTracker('right', armLengths(pose, 'right')),
    }
    this.slots = new Map(bones.map((name, i) => [name, i]))
    this.raw = new Array(bones.length)
    this.filtered = new Array(bones.length)
    this.expressions = new ExpressionRouterCore(bindings)
  }

  observe(frame: TrackingFrame, seq = 0, newEpoch = false) {
    const timestamp = this.webcam?.timestamp ?? -Infinity
    if (!newEpoch && (frame.timestamp < timestamp || (frame.timestamp === timestamp && seq <= this.seq))) return
    if (newEpoch) for (const side of sides) this.arms[side].reset()
    this.webcam = frame
    this.pending = frame
    this.seq = seq
  }

  get detectedHead() {
    return (this.phone?.targets ?? this.webcamFace).detectedHead
  }

  private sample(f: TrackingFrame, parts: DriverSettings['parts']) {
    const { timestamp: t, body } = f
    if (parts.torso && body?.torso) this.rotations.sample('spine', new Quaternion(...body.torso), t)
    for (const side of sides) {
      const measurement = parts.arms && body?.[`${side}Arm`]
      const arm = measurement && this.arms[side].sample(measurement, t, holdMs),
        hand = f[`${side}Hand`]
      if (arm) {
        this.rotations.sample(`${side}UpperArm`, new Quaternion(...arm.upper), t)
        this.values.sample(`${side}LowerArm`, arm.elbowFlex, t)
      } else if (body) {
        // A body seen without an arm usually means its hand left the frame, so the arm rests at the side.
        for (const targets of [this.rotations, this.values])
          for (const key of targets.keys()) if (key.startsWith(side)) targets.release(key, t)
      }
      if (parts.arms && hand?.wrist) this.rotations.sample(`${side}Hand`, new Quaternion(...hand.wrist), t)
      // A held world-space wrist would twist against a forearm that keeps tracking.
      else if (parts.arms && hand) this.rotations.release(`${side}Hand`, t)
      if (parts.hands && hand)
        for (const [finger, { curl, spread }] of Object.entries(hand.fingers)) {
          this.values.sample(side + finger + 'Curl', curl, t)
          this.values.sample(side + finger + 'Spread', spread, t)
        }
    }
  }

  /** Consume both rotation arrays before the next draw; undefined slots receive no write. */
  update(now: number, dt: number, settings: DriverSettings, cameraOrbit = rest, phone?: FaceSample) {
    const selected = selectFace(now, this.webcam, phone)
    if (phone && selected === phone) {
      if (this.phone?.sample !== phone) {
        const targets = this.phone?.targets ?? new FaceTargets()
        targets.sample(phone, settings.parts.face, true)
        this.phone = { sample: phone, targets }
      }
    } else this.phone = undefined
    if (this.pending) {
      this.webcamFace.sample(this.pending, settings.parts.face, false)
      this.sample(this.pending, settings.parts)
      this.pending = undefined
    }
    const headCorrection = settings.headFront && !settings.headFront.equals(rest)
      ? settings.headFront.clone().invert()
      : undefined
    const alpha = timeAlpha(dt, responseTime(clamp(1 - settings.smoothing, 0.1, 1)))
    const faceAlpha = timeAlpha(dt, fast)
    const enabled = (key: string) => settings.parts[key === 'spine' ? 'torso' : key.endsWith('Arm') || key.endsWith('Hand') ? 'arms' : 'hands']
    this.rotations.advance(alpha, enabled)
    this.values.advance(alpha, enabled)
    this.webcamFace.advance(now, alpha, faceAlpha, settings.parts.face)
    this.phone?.targets.advance(now, alpha, faceAlpha, settings.parts.face)
    const face = this.phone?.targets ?? this.webcamFace
    this.retarget(cameraOrbit, 'raw', face, headCorrection)
    this.retarget(cameraOrbit, 'filtered', face, headCorrection)
    const input = face.expressionInput()
    const expressions = this.expressions.update(input.active ? input : null)
    return { raw: this.raw, rotations: this.filtered, expressions, blendshapes: input.blendshapes }
  }

  private retarget(orbit: Quaternion, mode: 'raw' | 'filtered', face: FaceTargets, headCorrection?: Quaternion) {
    const target = <T,>(targets: HeldTargets<T>, key: string) => {
      const c = targets.get(key)
      return c && { value: c[mode], weight: mode === 'raw' ? +c.active : c.weight }
    }
    const scalar = (key: string) => {
      const c = target(this.values, key)
      return c && c.value * c.weight
    }
    const write = (key: string, local: Quaternion) => {
      const slot = this.slots.get(key)
      if (slot === undefined) return rest
      this[mode][slot] = local
      return local
    }
    const world = (key: string, parent: Quaternion, fallback: Quaternion, maxWeight = 1) => {
      const c = target(key === 'head' ? face.rotations : this.rotations, key)
      const weight = Math.min(c?.weight ?? 0, maxWeight)
      const value = c && key === 'head' && headCorrection ? headCorrection.clone().multiply(c.value) : c?.value
      const desired = value ? orbit.clone().multiply(value).slerp(fallback, 1 - weight) : fallback
      const local = write(key, parent.clone().invert().multiply(desired))
      return { rotation: parent.clone().multiply(local), weight }
    }
    const torso = target(this.rotations, 'spine')
    let spine = rest
    if (torso) {
      const axis = xAxis.clone().applyQuaternion(torso.value).applyQuaternion(orbit)
      const yaw = clamp(
        Math.atan2(-axis.z, axis.x) * SPINE_YAW_GAIN,
        -SPINE_YAW_CLAMP,
        SPINE_YAW_CLAMP,
      )
      const lean = Math.atan2(axis.y, Math.hypot(axis.x, axis.z))
      const target = new Quaternion(...headingLeanToQuat(yaw, lean))
      spine = write('spine', target.slerp(rest, 1 - torso.weight))
    }
    world('head', spine, rest)
    for (const side of sides) {
      const sign = side === 'left' ? 1 : -1
      const upper = world(`${side}UpperArm`, spine, armsDown[side])
      const elbow = `${side}LowerArm` as const
      const flex = scalar(elbow)
      const lower = flex === undefined ? rest : write(elbow, rotation(0, -sign * flex, 0))
      const forearm = upper.rotation.multiply(lower)
      world(`${side}Hand`, forearm, forearm, upper.weight)
      for (const [finger, bone] of [
        ['thumb', 'Thumb'], ['index', 'Index'], ['middle', 'Middle'], ['ring', 'Ring'], ['pinky', 'Little'],
      ] as const) {
        const curl = scalar(side + finger + 'Curl')
        if (curl === undefined) continue
        const spread = scalar(side + finger + 'Spread')!
        const joints = finger === 'thumb'
          ? (['Metacarpal', 'Proximal', 'Distal'] as const)
          : (['Proximal', 'Intermediate', 'Distal'] as const)
        for (const [i, joint] of joints.entries())
          write(`${side}${bone}${joint}`, rotation(
            0, i === 0 ? (sign * spread * Math.PI) / 6 : 0, sign * curl * Math.PI * (i === 2 ? 0.4 : 0.5),
          ))
      }
    }
  }
}
