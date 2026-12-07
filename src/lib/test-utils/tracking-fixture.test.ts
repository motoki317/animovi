import { expect, it } from 'vitest'
import { loadFixture, replay } from './tracking-fixture'

it.each([
  ['test', 228],
  ['test2', 438],
] as const)('replays the entire %s clip from zero at 15 fps', (clip, count) => {
  const frames = [...replay(loadFixture(clip))]
  expect(frames).toHaveLength(count)
  expect(
    frames.filter((f) => f.face && f.pose && f.poseWorld && f.blendshapes && f.matrix).length / count,
  ).toBeGreaterThan(0.9)
  for (const [i, f] of frames.entries()) {
    expect(f.time).toBeCloseTo(i / 15, 4)
    expect(f.source).toEqual({ width: 1920, height: 1080 })
    if (f.matrix) {
      expect(f.matrix).toHaveLength(16)
      expect(f.matrix.every(Number.isFinite)).toBe(true)
    }
    if (f.blendshapes) {
      expect(Object.keys(f.blendshapes)).toHaveLength(52)
      expect(Object.values(f.blendshapes).every((v) => v >= 0 && v <= 1 && Number.isFinite(v))).toBe(true)
      expect(f.blendshapes.eyeBlinkLeft).toBeDefined()
      expect(f.blendshapes.eyeBlinkRight).toBeDefined()
    }
    if (f.face) {
      for (const id of [
        33, 133, 263, 362, 168, 1, 2, 10, 234, 454, 159, 145, 386, 374, 468, 469, 470, 471, 472, 473, 474, 475,
        476, 477,
      ]) {
        const { x, y, z } = f.face[id]
        expect([x, y, z].every(Number.isFinite)).toBe(true)
      }
    }
    for (const pose of [f.pose, f.poseWorld]) {
      if (!pose) continue
      for (const id of [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24]) {
        const { x, y, z, visibility } = pose[id]
        expect([x, y, z, visibility].every(Number.isFinite)).toBe(true)
      }
    }
  }
})
