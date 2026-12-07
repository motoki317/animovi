import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { lerpScalar, responseTime, slerpRotation, timeAlpha } from '../math/exponential-smoother'
import type { TrackingFrame, TrackingFrameBuffer } from '../tracking/frame-buffer'
import { headingLeanToQuat } from '../math/quaternion'
import { boneSign } from './bone-sign'
import { ExpressionRouter } from './expression-router'

const SPINE_YAW_GAIN = 0.5
const SPINE_YAW_CLAMP = Math.PI / 4
const rest = new Quaternion()
const fast = responseTime(0.9)
const xAxis = new Vector3(1, 0, 0)
const sides = ['left', 'right'] as const

const remainingWeight = (age: number) => MathUtils.clamp((1000 - age) / 500, 0, 1)

class HeldTargets<T> extends Map<string, { raw: T; time: number; filtered: T; weight: number }> {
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
    })
  }

  read(key: string, now: number, alpha: number) {
    const c = this.get(key)
    if (!c) return undefined
    const weight = lerpScalar(c.weight, 1, alpha)
    // During acquisition the sample contributes alpha of the final weighted pose.
    if (weight) c.filtered = this.interpolate(c.filtered, c.raw, alpha / weight)
    c.weight = Math.min(remainingWeight(now - c.time), weight)
    return c
  }
}

const angles = (q: Quaternion) => {
  const { x, y, z } = new Euler().setFromQuaternion(q, 'ZYX')
  return { x, y, z }
}
const rotation = (x: number, y: number, z: number) =>
  new Quaternion().setFromEuler(new Euler(x, y, z, 'ZYX'))

const ARMS_DOWN_ROLL = Math.PI / 2.5
const armsDown = {
  left: rotation(0, 0, ARMS_DOWN_ROLL),
  right: rotation(0, 0, -ARMS_DOWN_ROLL),
}

export class AvatarDriver {
  readonly expressions: ExpressionRouter
  private readonly sign: number
  private lastFrame?: TrackingFrame
  private rotations = new HeldTargets(slerpRotation)
  private values = new HeldTargets(lerpScalar)
  private scores = new HeldTargets(lerpScalar)
  readonly snapshot: Record<
    string,
    { raw: { x: number; y: number; z: number }; applied: { x: number; y: number; z: number } }
  > = {}

  constructor(
    private vrm: VRM,
    private buffer: TrackingFrameBuffer,
    public smoothing = 0.5,
  ) {
    this.expressions = new ExpressionRouter(vrm)
    this.sign = boneSign(vrm)
  }

  blendshapes: Record<string, number> = {}

  private sample(f: TrackingFrame, channels: TrackingChannels) {
    const { timestamp: t } = f
    const face = channels.faceTracking !== false && f.face
    const body = channels.poseTracking !== false ? f.body : null
    if (face) {
      this.rotations.sample('head', new Quaternion(...face.rotation), t)
      this.values.sample('gazeX', face.gaze.x, t)
      this.values.sample('gazeY', face.gaze.y, t)
      for (const [name, v] of Object.entries(face.blendshapes)) this.scores.sample(name, v, t)
    }
    if (body) this.rotations.sample('spine', new Quaternion(...body.torso), t)
    for (const side of sides) {
      const arm = body?.[`${side}Arm`],
        hand = channels.handTracking !== false ? f[`${side}Hand`] : null
      if (arm) {
        this.rotations.sample(`${side}UpperArm`, new Quaternion(...arm.upper), t)
        this.values.sample(`${side}LowerArm`, arm.elbowFlex, t)
      }
      if (hand?.wrist) this.rotations.sample(`${side}Hand`, new Quaternion(...hand.wrist), t)
      if (hand)
        for (const [finger, { curl, spread }] of Object.entries(hand.fingers)) {
          this.values.sample(side + finger + 'Curl', curl, t)
          this.values.sample(side + finger + 'Spread', spread, t)
        }
    }
  }

  update(now: number, dt: number, cameraOrbit: Quaternion, channels: TrackingChannels = {}) {
    const frame = this.buffer.latest()?.frame
    if (frame && frame !== this.lastFrame) {
      this.sample(frame, channels)
      this.lastFrame = frame
    }
    const alpha = timeAlpha(dt, responseTime(MathUtils.clamp(1 - this.smoothing, 0.1, 1)))
    const faceAlpha = timeAlpha(dt, fast)
    this.retarget(now, alpha, cameraOrbit, 'raw')
    this.retarget(now, alpha, cameraOrbit, 'filtered')
    const gazeAxis = (key: string) => {
      const c = this.values.read(key, now, faceAlpha)
      return c ? c.filtered * c.weight : 0
    }
    const gaze = { x: gazeAxis('gazeX'), y: gazeAxis('gazeY') }
    const blendshapes: Record<string, number> = {}
    for (const key of this.scores.keys()) {
      const c = this.scores.read(key, now, faceAlpha)!
      if (c.weight) blendshapes[key] = c.weight * c.filtered
    }
    this.blendshapes = blendshapes
    this.expressions.update(this.values.get('gazeX')?.weight ? { blendshapes, gaze } : null)
  }

  private retarget(now: number, alpha: number, orbit: Quaternion, mode: 'raw' | 'filtered') {
    const target = <T,>(targets: HeldTargets<T>, key: string) => {
      const c = mode === 'raw' ? targets.get(key) : targets.read(key, now, alpha)
      return c && { value: c[mode], weight: mode === 'raw' ? remainingWeight(now - c.time) : c.weight }
    }
    const scalar = (key: string) => {
      const c = target(this.values, key)
      return c && c.value * c.weight
    }
    const write = (key: VRMHumanBoneName, local: Quaternion) => {
      const bone = this.vrm.humanoid.getNormalizedBoneNode(key)
      if (!bone) return rest
      const signed = new Quaternion(this.sign * local.x, local.y, this.sign * local.z, local.w)
      const localAngles = angles(signed)
      if (mode === 'raw') this.snapshot[key] = { raw: localAngles, applied: localAngles }
      else {
        bone.quaternion.copy(signed)
        this.snapshot[key].applied = localAngles
      }
      return local
    }
    const world = (key: VRMHumanBoneName, parent: Quaternion, fallback: Quaternion, maxWeight = 1) => {
      const c = target(this.rotations, key)
      const weight = Math.min(c?.weight ?? 0, maxWeight)
      const desired = c ? orbit.clone().multiply(c.value).slerp(fallback, 1 - weight) : fallback
      const local = write(key, parent.clone().invert().multiply(desired))
      return { rotation: parent.clone().multiply(local), weight }
    }
    const torso = target(this.rotations, 'spine')
    let spine = rest
    if (torso) {
      const axis = xAxis.clone().applyQuaternion(torso.value).applyQuaternion(orbit)
      const yaw = MathUtils.clamp(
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
          write(`${side}${bone}${joint}` as VRMHumanBoneName, rotation(
            0, i === 0 ? (sign * spread * Math.PI) / 6 : 0, sign * curl * Math.PI * (i === 2 ? 0.4 : 0.5),
          ))
      }
    }
  }
}

export type AppliedRotations = AvatarDriver['snapshot']
export interface TrackingChannels {
  faceTracking?: boolean
  poseTracking?: boolean
  handTracking?: boolean
}
