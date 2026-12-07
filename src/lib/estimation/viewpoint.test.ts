import { expect, it } from 'vitest'
import { estimators } from './index'
import { observe } from './observation'
import { loadFixture, replay } from '../test-utils/tracking-fixture'

it.each([
  ['test', 0, 0.934, 15, [3.083, -2.024, 0.062, 0.998]],
  ['test2', 0, 0.934, 15, [3.374, -2.417, 0.013, 0.998]],
  ['test2', 10, 11, 16, [2.761, -1.044, -0.007, 0.997]],
  ['test2', 16, 18, 22, [2.805, -1.308, 0.144, 0.998]],
] as const)(
  'replays the measured shoulder cues: %s at %s–%s s',
  (clip, from, to, count, expected) => {
    const samples = [...replay(loadFixture(clip))]
      .filter((f) => from <= f.time && f.time <= to)
      .flatMap((f) => {
        const sample = estimators.viewpoint.sample(
          observe({
            source: f.source,
            face: f.face ?? [],
            pose: f.pose ?? [],
            poseWorld: f.poseWorld ?? [],
            blendshapes: [],
            leftHand: [],
            rightHand: [],
          }),
        )
        return sample ? [sample] : []
      })
    expect(samples).toHaveLength(count)
    const keys = [
      'shoulderWidth',
      'shoulderToFaceY',
      'shoulderDepthRatio',
      'shoulderVisibility',
    ] as const
    keys.forEach((key, i) => {
      const values = samples.map((s) => s[key]!).sort((a, b) => a - b)
      const median = (values[Math.floor((count - 1) / 2)] + values[Math.floor(count / 2)]) / 2
      expect(Math.abs(median - expected[i])).toBeLessThanOrEqual(0.00051)
    })
  },
)

it('cannot disambiguate the side of an orbit without world depth', () => {
  const f = [...replay(loadFixture('test'))][0]
  const obs = observe({
    source: f.source,
    pose: f.pose!,
    face: f.face!,
    poseWorld: [],
    blendshapes: [],
    leftHand: [],
    rightHand: [],
  })
  expect(estimators.viewpoint.sample(obs)).toBeNull()
  expect(estimators.viewpoint.sample({ ...obs, pose: [] })).toBeNull()
})

it('does not calibrate on a non-finite shoulder or a collapsed image span', () => {
  const f = [...replay(loadFixture('test'))][0]
  const obs = observe({
    source: f.source,
    face: f.face!,
    pose: f.pose!,
    poseWorld: f.poseWorld!,
    leftHand: [],
    rightHand: [],
    blendshapes: [],
  })
  obs.pose[11].x = NaN
  expect(estimators.viewpoint.sample(obs)).toBeNull()
  obs.pose[11] = obs.pose[12]
  expect(estimators.viewpoint.sample(obs)).toBeNull()
})
