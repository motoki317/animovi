import { VRMHumanBoneParentMap, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm'
import { Vector3 } from 'three'

export interface AvatarMetrics {
  anchor: Vector3
  unit: number
}
const cache = new WeakMap<VRM, AvatarMetrics>()

export function avatarMetrics(vrm: VRM): AvatarMetrics | null {
  const cached = cache.get(vrm)
  if (cached) return cached
  const pose = vrm.humanoid.normalizedRestPose
  if (!pose.head?.position || !pose.hips?.position) return null
  const anchor = new Vector3()
  // Normalized rest bones have identity rotations and parent-local translations.
  for (let bone: VRMHumanBoneName | null = 'head'; bone; bone = VRMHumanBoneParentMap[bone]) {
    const position = pose[bone]?.position
    if (position) anchor.add(new Vector3(...position))
  }
  vrm.scene.localToWorld(anchor)
  const hips = vrm.scene.localToWorld(new Vector3(...pose.hips.position))
  const unit = hips.distanceTo(anchor)
  if (!Number.isFinite(unit) || unit === 0) return null
  const metrics = { anchor, unit }
  cache.set(vrm, metrics)
  return metrics
}
