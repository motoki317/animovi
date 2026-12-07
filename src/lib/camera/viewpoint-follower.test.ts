import { estimators } from '../estimation'
import { observe } from '../estimation/observation'
import { loadFixture, replay } from '../test-utils/tracking-fixture'
import { expect, it } from 'vitest'
import { ViewpointFollower } from './viewpoint-follower'

const sample = (x: number, scale = 1) => ({ anchor: { x, y: 0 }, scale })

it('requires 15 consecutive stable samples, not render ticks, and recaptures on epoch or request', () => {
  const f = new ViewpointFollower()
  let t = 0
  const send = (x: number, scale = 1, epoch = 1) => f.observe(epoch, ++t, sample(x, scale))
  for (let i = 0; i < 14; i++) send(0)
  for (let i = 0; i < 50; i++) f.update(t, 0.1)
  send(0.04)
  expect(f.ready).toBe(false)
  f.observe(1, ++t, null)
  for (let i = 0; i < 14; i++) send(0.04)
  expect(f.ready).toBe(false)
  send(0.04)
  send(0.34, 10)
  const alpha = 1 - Math.exp(-0.1 / 0.15)
  expect(f.update(t, 0.1)).toMatchObject({
    x: expect.closeTo(0.3 * alpha),
    k: expect.closeTo(1 - 0.6 * alpha),
  })
  f.recenter()
  expect(f.ready).toBe(false)
  for (let i = 0; i < 15; i++) send(0.5)
  expect(f.ready).toBe(true)
  send(0.5, 1, 2)
  expect(f.ready).toBe(false)
})

it('holds through 1.5 s of loss then returns to base in one wall-clock second', () => {
  const f = new ViewpointFollower()
  for (let i = 0; i < 15; i++) f.observe(1, i, sample(0))
  f.observe(1, 100, sample(-0.3, 0.1))
  for (let t = 100; t <= 1600; t += 100) f.update(t, 0.1)
  expect(f.update(1600, 0)).toMatchObject({ k: expect.closeTo(2.5, 3), x: expect.closeTo(-0.3, 3) })
  f.observe(1, 2100, null)
  expect(f.update(2100, 0.01).k).toBeCloseTo(1.75, 3)
  expect(f.update(2600, 0.01)).toEqual({ k: 1, x: 0, y: 0 })
})

it.each(['test', 'test2'] as const)('follows matrix depth on the recorded %s clip', (clip) => {
  const f = new ViewpointFollower()
  const errors: number[] = [],
    factors: number[] = [],
    neutralDepths: number[] = []
  for (const frame of replay(loadFixture(clip))) {
    const obs = observe({
      source: frame.source,
      face: frame.face ?? [],
      pose: [],
      poseWorld: [],
      leftHand: [],
      rightHand: [],
      blendshapes: [],
    })
    const sample = estimators.placement.sample(obs)
    if (!f.ready && frame.matrix) neutralDepths.push(frame.matrix[14])
    const t = frame.time * 1000
    f.observe(1, t, sample)
    const { k } = f.update(t, 1 / 15)
    if (!f.ready || !sample || !frame.matrix) continue
    const depthRatio =
      frame.matrix[14] / (neutralDepths.reduce((sum, d) => sum + d, 0) / neutralDepths.length)
    factors.push(k)
    errors.push(Math.abs(k / depthRatio - 1))
  }
  expect(neutralDepths).toHaveLength(15)
  expect(errors).toHaveLength(clip === 'test' ? 214 : 415)
  const percentile = (values: number[], q: number) =>
    values.sort((a, b) => a - b)[Math.ceil(q * values.length) - 1]
  expect(percentile(errors, 0.95)).toBeLessThanOrEqual(0.1)
  if (clip === 'test') {
    expect(percentile(factors, 0.05)).toBeGreaterThanOrEqual(0.95)
    expect(percentile(factors, 0.95)).toBeLessThanOrEqual(1.05)
  }
  console.info(clip, {
    coverage: errors.length,
    p95Error: percentile(errors, 0.95),
    k05: percentile(factors, 0.05),
    k95: percentile(factors, 0.95),
  })
})
