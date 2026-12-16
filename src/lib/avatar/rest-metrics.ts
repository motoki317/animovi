import type { Matrix4 } from 'three/src/math/Matrix4.js'
import { Vector3 } from 'three/src/math/Vector3.js'

export interface AvatarMetrics {
  anchor: Vector3
  unit: number
}

type Position = readonly [number, number, number]

const headChain = ['head', 'neck', 'upperChest', 'chest', 'spine', 'hips'] as const
export type RestPose = Partial<Record<(typeof headChain)[number] | `${'left' | 'right'}${'LowerArm' | 'Hand'}`, { position?: Position }>>

export function restMetrics(pose: RestPose, world: Matrix4): AvatarMetrics | null {
  if (!pose.head?.position || !pose.hips?.position) return null
  const anchor = new Vector3()
  // Normalized rest bones have identity rotations and parent-local translations.
  for (const bone of headChain) {
    const position = pose[bone]?.position
    if (position) anchor.add(new Vector3(...position))
  }
  anchor.applyMatrix4(world)
  const hips = new Vector3(...pose.hips.position).applyMatrix4(world)
  const unit = hips.distanceTo(anchor)
  return Number.isFinite(unit) && unit > 0 ? { anchor, unit } : null
}

export function armLengths(pose: RestPose | undefined, side: 'left' | 'right') {
  const elbow = pose?.[`${side}LowerArm`]?.position, wrist = pose?.[`${side}Hand`]?.position
  if (!elbow || !wrist) return
  const upper = Math.hypot(...elbow), fore = Math.hypot(...wrist)
  if (upper > 0 && fore > 0 && Number.isFinite(upper + fore)) return { upper, fore }
}
