import { bodyVolumes } from './body-volumes'
import { VRMHumanBoneName, type VRM } from '@pixiv/three-vrm'
import { Euler, Quaternion } from 'three'
import type { TrackingFrameBuffer } from '../tracking/frame-buffer'
import { Engine } from '../engine/engine'
import type { ViewpointFollower } from '../camera/viewpoint-follower'
import type { AvatarDriverCore } from './avatar-driver-core'
import { boneSign } from './bone-sign'
import { ExpressionRouter, expressionRig } from './expression-router'

const angles = (q: Quaternion) => {
  const { x, y, z } = new Euler().setFromQuaternion(q, 'ZYX')
  return { x, y, z }
}

export class AvatarAdapter {
  readonly expressions: ExpressionRouter
  readonly snapshot: Record<string, { raw: ReturnType<typeof angles>; applied: ReturnType<typeof angles> }> = {}
  blendshapes: Record<string, number> = {}
  readonly engine: Engine
  private readonly bones
  private readonly sign: number

  constructor(vrm: VRM, follower?: ViewpointFollower) {
    const rig = expressionRig(vrm)
    this.bones = Object.values(VRMHumanBoneName).flatMap((key) => {
      const node = vrm.humanoid.getNormalizedBoneNode(key)
      return node ? [{ key, node }] : []
    })
    this.engine = new Engine(
      this.bones.map(({ key }) => key), rig.bindings, null, follower, vrm.humanoid.normalizedRestPose, bodyVolumes(vrm),
    )
    this.expressions = new ExpressionRouter(vrm, rig, this.engine.driver.expressions)
    this.sign = boneSign(vrm)
  }

  apply(frame: ReturnType<AvatarDriverCore['update']>) {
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

export function trackingParts(channels: TrackingChannels) {
  const pose = channels.poseTracking !== false
  return { face: channels.faceTracking !== false, torso: pose, arms: pose, hands: channels.handTracking !== false }
}

export class AvatarDriver extends AvatarAdapter {
  constructor(vrm: VRM, private buffer: TrackingFrameBuffer, public smoothing = 0.5) { super(vrm) }

  update(now: number, dt: number, cameraOrbit: Quaternion, channels: TrackingChannels = {}) {
    const latest = this.buffer.latest()
    if (latest) this.engine.driver.observe(latest.frame, latest.seq)
    this.apply(this.engine.driver.update(now, dt, { smoothing: this.smoothing, parts: trackingParts(channels) }, cameraOrbit))
  }
}

export type AppliedRotations = AvatarDriver['snapshot']
export interface TrackingChannels {
  faceTracking?: boolean
  poseTracking?: boolean
  handTracking?: boolean
}
