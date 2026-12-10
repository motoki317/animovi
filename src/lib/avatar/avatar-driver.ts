import { VRMHumanBoneName, type VRM } from '@pixiv/three-vrm'
import { Euler, Quaternion } from 'three'
import type { TrackingFrameBuffer } from '../tracking/frame-buffer'
import { AvatarDriverCore } from './avatar-driver-core'
import { boneSign } from './bone-sign'
import { ExpressionRouter, expressionRig } from './expression-router'

const angles = (q: Quaternion) => {
  const { x, y, z } = new Euler().setFromQuaternion(q, 'ZYX')
  return { x, y, z }
}

export class AvatarDriver {
  readonly expressions: ExpressionRouter
  readonly snapshot: Record<string, { raw: ReturnType<typeof angles>; applied: ReturnType<typeof angles> }> = {}
  blendshapes: Record<string, number> = {}
  private readonly core: AvatarDriverCore
  private readonly bones
  private readonly sign: number

  constructor(vrm: VRM, private buffer: TrackingFrameBuffer, public smoothing = 0.5) {
    const rig = expressionRig(vrm)
    this.bones = Object.values(VRMHumanBoneName).flatMap((key) => {
      const node = vrm.humanoid.getNormalizedBoneNode(key)
      return node ? [{ key, node }] : []
    })
    this.core = new AvatarDriverCore(this.bones.map(({ key }) => key), rig.bindings)
    this.expressions = new ExpressionRouter(vrm, rig, this.core.expressions)
    this.sign = boneSign(vrm)
  }

  update(now: number, dt: number, cameraOrbit: Quaternion, channels: TrackingChannels = {}) {
    const latest = this.buffer.latest()
    if (latest) this.core.observe(latest.frame, latest.seq)
    const pose = channels.poseTracking !== false
    const parts = { face: channels.faceTracking !== false, torso: pose, arms: pose, hands: channels.handTracking !== false }
    const frame = this.core.update(now, dt, { smoothing: this.smoothing, parts }, cameraOrbit)
    const signed = (q: Quaternion) => new Quaternion(this.sign * q.x, q.y, this.sign * q.z, q.w)
    for (const [i, { key, node }] of this.bones.entries()) {
      const rotation = frame.rotations[i]
      if (!rotation) continue
      node.quaternion.copy(signed(rotation))
      this.snapshot[key] = { raw: angles(signed(frame.raw[i]!)), applied: angles(node.quaternion) }
    }
    this.blendshapes = frame.blendshapes
    this.expressions.apply(frame.expressions)
  }
}

export type AppliedRotations = AvatarDriver['snapshot']
export interface TrackingChannels {
  faceTracking?: boolean
  poseTracking?: boolean
  handTracking?: boolean
}
