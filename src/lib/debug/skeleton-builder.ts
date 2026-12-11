import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import * as THREE from 'three'
import type { RawLandmarks, RawLandmark } from '../tracking/detection'
import type { AppliedRotations } from '../avatar/avatar-driver'
import {
  AXIS_JOINTS,
  HAND_JOINTS,
  HAND_MIDDLE_MCP_INDEX,
  HAND_SIDES,
  HAND_WRIST_INDEX,
  POSE_INDICES,
  type Skeleton,
  type SkeletonPoint,
  type Vec3,
} from './skeleton-model'

// Lower than the 0.5 that body-frame.ts uses to drive the VRM, so that the
// overlay also draws the noisy detections that the solver drops.
const VISIBILITY_THRESHOLD = 0.1

interface Frame {
  origin: Vec3
  scale: number
}

function shoulderFrameFromPose(pose: RawLandmark[]): Frame | null {
  const ls = pose[POSE_INDICES.leftShoulder]
  const rs = pose[POSE_INDICES.rightShoulder]
  if (!ls || !rs) return null
  if ((ls.visibility ?? 1) < VISIBILITY_THRESHOLD) return null
  if ((rs.visibility ?? 1) < VISIBILITY_THRESHOLD) return null

  const dx = rs.x - ls.x
  const dy = rs.y - ls.y
  const dz = rs.z - ls.z
  const shoulderWidth = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (shoulderWidth < 0.001) return null

  return {
    origin: {
      x: (ls.x + rs.x) / 2,
      y: (ls.y + rs.y) / 2,
      z: (ls.z + rs.z) / 2,
    },
    scale: shoulderWidth,
  }
}

function normalizeLandmark(p: RawLandmark, frame: Frame): Vec3 {
  return {
    // Match the horizontal axis of the solver.
    x: -((p.x - frame.origin.x) / frame.scale),
    // MediaPipe image y grows downward.
    y: -((p.y - frame.origin.y) / frame.scale),
    z: (p.z - frame.origin.z) / frame.scale,
  }
}

function addPosePoints(
  out: Record<string, SkeletonPoint>,
  pose: RawLandmark[],
  frame: Frame,
): void {
  for (const [name, idx] of Object.entries(POSE_INDICES) as Array<[keyof typeof POSE_INDICES, number]>) {
    const lm = pose[idx]
    if (!lm) continue
    out[name] = {
      position: normalizeLandmark(lm, frame),
      visible: (lm.visibility ?? 1) >= VISIBILITY_THRESHOLD,
    }
  }
}

function addHandPoints(
  out: Record<string, SkeletonPoint>,
  hand: RawLandmark[],
  frame: Frame,
  side: (typeof HAND_SIDES)[number],
): void {
  const wristPoint = out[`${side}Wrist`]
  // Anchor the hand at the pose wrist and draw every hand at the same palm
  // size (wrist to middle MCP), whatever its size in the image.
  const handWrist = hand[HAND_WRIST_INDEX]
  const middleMCP = hand[HAND_MIDDLE_MCP_INDEX]
  if (!wristPoint || !handWrist || !middleMCP) return

  const dx = middleMCP.x - handWrist.x
  const dy = middleMCP.y - handWrist.y
  const dz = middleMCP.z - handWrist.z
  const palmSize = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (palmSize < 0.001) return

  // In shoulder widths.
  const targetPalmSize = 0.25

  for (const [partName, index] of HAND_JOINTS) {
    const lm = hand[index]
    if (!lm) continue

    const localX = (lm.x - handWrist.x) / palmSize * targetPalmSize
    const localY = (lm.y - handWrist.y) / palmSize * targetPalmSize
    const localZ = (lm.z - handWrist.z) / palmSize * targetPalmSize

    const fullName = `${side}${partName}`
    out[fullName] = {
      position: {
        x: wristPoint.position.x - localX,
        y: wristPoint.position.y - localY,
        z: wristPoint.position.z + localZ,
      },
      visible: true,
    }
  }
}

/** Returns null when the pose has no usable pair of shoulders. */
export function buildRawSkeleton(raw: RawLandmarks): Skeleton | null {
  if (!raw.pose || raw.pose.length === 0) return null
  const frame = shoulderFrameFromPose(raw.pose)
  if (!frame) return null

  const points: Record<string, SkeletonPoint> = {}
  addPosePoints(points, raw.pose, frame)

  for (const side of HAND_SIDES) {
    const hand = raw[`${side}Hand`]
    if (hand && hand.length > 0) addHandPoints(points, hand, frame, side)
  }

  return { points, axes: [] }
}

const _tmpVec = new THREE.Vector3()

function sampleBonePosition(vrm: VRM, boneName: VRMHumanBoneName, frame: Frame): Vec3 | null {
  const bone = vrm.humanoid.getNormalizedBoneNode(boneName)
  if (!bone) return null
  bone.getWorldPosition(_tmpVec)
  return {
    x: (_tmpVec.x - frame.origin.x) / frame.scale,
    y: (_tmpVec.y - frame.origin.y) / frame.scale,
    z: (_tmpVec.z - frame.origin.z) / frame.scale,
  }
}

// MediaPipe shoulders align with the upper arms. VRM shoulder bones are optional clavicles.
const VRM_BONE_FOR_POINT = {
  leftShoulder: 'leftUpperArm',
  rightShoulder: 'rightUpperArm',
  leftElbow: 'leftLowerArm',
  rightElbow: 'rightLowerArm',
  leftWrist: 'leftHand',
  rightWrist: 'rightHand',
  leftHip: 'leftUpperLeg',
  rightHip: 'rightUpperLeg',
  nose: 'head',
  spine: 'spine',
  head: 'head',
} as const

// Uses the same bones as the leftShoulder and rightShoulder points, so the
// drawn shoulder width is 1 as on the raw side.
function shoulderFrameFromVRM(vrm: VRM): Frame | null {
  const ls = vrm.humanoid.getNormalizedBoneNode(VRM_BONE_FOR_POINT.leftShoulder)
  const rs = vrm.humanoid.getNormalizedBoneNode(VRM_BONE_FOR_POINT.rightShoulder)
  if (!ls || !rs) return null

  const lPos = ls.getWorldPosition(new THREE.Vector3())
  const rPos = rs.getWorldPosition(new THREE.Vector3())
  const width = lPos.distanceTo(rPos)
  if (width < 0.001) return null

  return {
    origin: { x: (lPos.x + rPos.x) / 2, y: (lPos.y + rPos.y) / 2, z: (lPos.z + rPos.z) / 2 },
    scale: width,
  }
}

/**
 * Calls `vrm.scene.updateMatrixWorld(true)`. Returns null without a VRM or
 * without both upper-arm bones.
 */
export function buildAppliedSkeleton(
  vrm: VRM | null,
  applied: AppliedRotations,
): Skeleton | null {
  if (!vrm) return null
  // Rotations that the driver set this frame reach matrixWorld only at the
  // next matrix update.
  vrm.scene.updateMatrixWorld(true)

  const frame = shoulderFrameFromVRM(vrm)
  if (!frame) return null

  const points: Record<string, SkeletonPoint> = {}

  for (const [pointName, boneName] of Object.entries(VRM_BONE_FOR_POINT)) {
    const pos = sampleBonePosition(vrm, boneName, frame)
    if (pos) points[pointName] = { position: pos, visible: true }
  }

  // VRM 1.0 hand-bone names. three-vrm also exposes VRM 0.x models under them.
  for (const side of HAND_SIDES) {
    if (!points[`${side}Wrist`]) continue
    for (const [partName, , boneSuffix] of HAND_JOINTS) {
      const pos = sampleBonePosition(vrm, `${side}${boneSuffix}`, frame)
      if (pos) points[`${side}${partName}`] = { position: pos, visible: true }
    }
  }

  const axes = AXIS_JOINTS.flatMap((joint) => {
    const rot = applied[VRM_BONE_FOR_POINT[joint]]
    if (!rot) return []
    if (!points[joint]) return []
    return [{
      point: joint,
      rotation: { x: rot.applied.x, y: rot.applied.y, z: rot.applied.z },
    }]
  })

  return { points, axes }
}
