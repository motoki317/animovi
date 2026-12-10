import type { VRM } from '@pixiv/three-vrm'
import { restMetrics, type AvatarMetrics } from './rest-metrics'
export type { AvatarMetrics } from './rest-metrics'

const cache = new WeakMap<VRM, AvatarMetrics>()

export function avatarMetrics(vrm: VRM): AvatarMetrics | null {
  const cached = cache.get(vrm)
  if (cached) return cached
  vrm.scene.updateWorldMatrix(true, false)
  const metrics = restMetrics(vrm.humanoid.normalizedRestPose, vrm.scene.matrixWorld)
  if (metrics) cache.set(vrm, metrics)
  return metrics
}
