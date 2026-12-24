import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import type { VRM } from '@pixiv/three-vrm'
import { buildAppliedSkeleton, buildRawSkeleton } from './skeleton-builder'
import { POSE_INDICES } from './skeleton-model'
import type { RawLandmark } from '../tracking/detection'

function emptyPose(): RawLandmark[] {
  return new Array(33).fill(null).map(() => ({ x: 0, y: 0, z: 0, visibility: 1 }))
}

function mockVRM(bonePositions: Record<string, [number, number, number]>): VRM {
  const scene = new THREE.Group()
  const bones: Record<string, THREE.Object3D> = {}
  for (const [name, [x, y, z]] of Object.entries(bonePositions)) {
    const bone = new THREE.Object3D()
    bone.position.set(x, y, z)
    scene.add(bone)
    bones[name] = bone
  }
  return {
    scene,
    humanoid: { getNormalizedBoneNode: (name: string) => bones[name] ?? null },
  } as unknown as VRM
}

const rotation = (x: number) => ({ applied: { x, y: 0, z: 0 }, raw: { x: 0, y: 0, z: 0 } })

describe('buildAppliedSkeleton', () => {
  it('scales by upper-arm width even when the VRM has clavicle bones', () => {
    const vrm = mockVRM({
      leftShoulder: [0.03, 1.4, 0],
      rightShoulder: [-0.03, 1.4, 0],
      leftUpperArm: [0.15, 1.4, 0],
      rightUpperArm: [-0.15, 1.4, 0],
    })

    const skel = buildAppliedSkeleton(vrm, {})
    expect(skel).not.toBeNull()

    const l = skel!.points.leftShoulder.position
    const r = skel!.points.rightShoulder.position
    expect(Math.hypot(l.x - r.x, l.y - r.y, l.z - r.z)).toBeCloseTo(1, 5)
  })

  it('emits axis triads in overlay order with the rotation of each VRM bone', () => {
    const vrm = mockVRM({
      leftUpperArm: [0.15, 1.4, 0],
      rightUpperArm: [-0.15, 1.4, 0],
      leftLowerArm: [0.4, 1.4, 0],
      rightLowerArm: [-0.4, 1.4, 0],
      spine: [0, 1.1, 0],
      head: [0, 1.6, 0],
    })

    const skel = buildAppliedSkeleton(vrm, {
      spine: rotation(1),
      head: rotation(2),
      leftUpperArm: rotation(3),
      leftLowerArm: rotation(4),
      rightUpperArm: rotation(5),
      rightLowerArm: rotation(6),
    })
    expect(skel).not.toBeNull()

    expect(skel!.axes).toEqual([
      { point: 'spine', rotation: { x: 1, y: 0, z: 0 } },
      { point: 'head', rotation: { x: 2, y: 0, z: 0 } },
      { point: 'leftShoulder', rotation: { x: 3, y: 0, z: 0 } },
      { point: 'leftElbow', rotation: { x: 4, y: 0, z: 0 } },
      { point: 'rightShoulder', rotation: { x: 5, y: 0, z: 0 } },
      { point: 'rightElbow', rotation: { x: 6, y: 0, z: 0 } },
    ])
  })
})

describe('buildRawSkeleton', () => {
  // The user's left is on the right of an unmirrored camera image.
  function pose(patch: Partial<Record<keyof typeof POSE_INDICES, Partial<RawLandmark>>> = {}) {
    const points = emptyPose()
    const shoulders = { leftShoulder: { x: 0.1 }, rightShoulder: { x: -0.1 } }
    for (const [name, point] of Object.entries({ ...shoulders, ...patch })) {
      Object.assign(points[POSE_INDICES[name as keyof typeof POSE_INDICES]], point)
    }
    return points
  }

  it('returns null without a usable pair of shoulders', () => {
    expect(buildRawSkeleton({})).toBeNull()
    expect(buildRawSkeleton({ pose: [] })).toBeNull()
    const hidden = { visibility: 0.05 }
    expect(buildRawSkeleton({ pose: pose({ leftShoulder: hidden, rightShoulder: hidden }) })).toBeNull()
  })

  it('draws a pose in the same place as an avatar that copies it', () => {
    const joints = {
      leftShoulder: [0.1, 0, 0], rightShoulder: [-0.1, 0, 0],
      leftWrist: [0.3, 0.2, 0.1], rightWrist: [-0.3, -0.1, 0.05],
    } as const
    const raw = buildRawSkeleton({
      pose: pose(Object.fromEntries(Object.entries(joints).map(([name, [x, y, z]]) => [name, { x, y, z }]))),
    })!
    const applied = buildAppliedSkeleton(mockVRM({
      leftUpperArm: [...joints.leftShoulder], rightUpperArm: [...joints.rightShoulder],
      leftHand: [...joints.leftWrist], rightHand: [...joints.rightWrist],
    }), {})!
    for (const name of Object.keys(joints)) {
      for (const axis of ['x', 'y', 'z'] as const) {
        expect(raw.points[name].position[axis]).toBeCloseTo(applied.points[name].position[axis])
      }
    }
  })

  it('marks invisible landmarks as not visible', () => {
    const { points } = buildRawSkeleton({ pose: pose({ leftWrist: { visibility: 0.05 } }) })!
    expect(points.leftWrist.visible).toBe(false)
    expect(points.leftShoulder.visible).toBe(true)
  })

  it('anchors a hand to the wrist and points it as the landmarks do', () => {
    const leftHand = Array.from({ length: 21 }, (_, i) => ({ x: 0.7 + i * 0.01, y: 0.3 + i * 0.01, z: i * 0.01 }))
    const { points } = buildRawSkeleton({ pose: pose({ leftWrist: { x: 0.3 } }), leftHand })!
    const wrist = points.leftWrist.position
    const tip = points.leftMiddleTip.position
    expect([tip.x - wrist.x, tip.y - wrist.y, tip.z - wrist.z].every((d) => d > 0.1 && d < 0.5)).toBe(true)
  })
})
