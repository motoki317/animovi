import { expect, it } from 'vitest'
import { Group } from 'three'
import type { VRM } from '@pixiv/three-vrm'
import { avatarMetrics } from './avatar-metrics'

it('uses the normalized rest chain, optional bones and the scene world transform', () => {
  const scene = new Group()
  const parent = new Group()
  parent.add(scene)
  parent.scale.setScalar(2)
  parent.position.x = 3
  scene.rotation.y = Math.PI
  const vrm = {
    scene,
    humanoid: {
      normalizedRestPose: {
        hips: { position: [0, 1, 0] },
        spine: { position: [0, 0.5, 0] },
        head: { position: [0, 0, 0.5] },
      },
    },
  } as unknown as VRM
  const metrics = avatarMetrics(vrm)!
  expect(metrics.anchor.toArray()).toEqual([3, 3, -1])
  expect(metrics.unit).toBeCloseTo(Math.SQRT2)
  expect(avatarMetrics(vrm)).toBe(metrics)
})
