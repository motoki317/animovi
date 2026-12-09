import { estimators } from '../estimation'
import { observe } from '../estimation/observation'
import { loadFixture, replay } from '../test-utils/tracking-fixture'
import { expect, it } from 'vitest'
import { ViewpointFollower } from './viewpoint-follower'
import { followControls } from './follow-controls'
import { restoreControls } from '../slider-control'

const defaults = restoreControls(followControls)
const sample = (x: number, scale = 1) => ({ anchor: { x, y: 0 }, scale })

it('requires 15 consecutive stable samples, not render ticks, and recaptures on epoch or request', () => {
  const f = new ViewpointFollower()
  let t = 0
  const send = (x: number, scale = 1, epoch = 1) => f.observe(epoch, ++t, sample(x, scale))
  for (let i = 0; i < 14; i++) send(0)
  for (let i = 0; i < 50; i++) f.update(t, 0.1, false, defaults)
  send(0.04)
  expect(f.ready).toBe(false)
  f.observe(1, ++t, null)
  for (let i = 0; i < 14; i++) send(0.04)
  expect(f.ready).toBe(false)
  send(0.04)
  send(0.34, 10)
  const alpha = 1 - Math.exp(-0.1 / 0.65)
  expect(f.update(t, 0.1, false, { positionSmoothing: 0.65, angleSmoothing: 0 })).toMatchObject({
    x: expect.closeTo(0.3 * alpha),
    k: expect.closeTo(1 - 0.6 * alpha),
  })
  expect(f.update(t, 0.01, false, { positionSmoothing: 0, angleSmoothing: 2 })).toMatchObject({
    x: expect.closeTo(0.3), k: 0.4,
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
  for (let t = 100; t <= 1600; t += 100) f.update(t, 0.1, false, { positionSmoothing: 0.15, angleSmoothing: 0 })
  expect(f.update(1600, 0, false, defaults)).toMatchObject({ k: expect.closeTo(2.5, 3), x: expect.closeTo(-0.3, 3) })
  f.observe(1, 2100, null)
  expect(f.update(2100, 0.01, false, defaults).k).toBeCloseTo(1.75, 3)
  expect(f.update(2600, 0.01, false, defaults)).toMatchObject({ k: 1, x: 0, y: 0 })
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
    const { k } = f.update(t, 1 / 15, false, defaults)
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

it.each([
  ['test', 0.4, 20], ['test2', 0.4, 20],
  ['test', defaults.angleSmoothing, 18], ['test2', defaults.angleSmoothing, 18],
] as const)(
  'limits fixed-camera drift and follows the recorded orbit: %s, angle smoothing %s s',
  (clip, angleSmoothing, minOrbit) => {
    const follower = new ViewpointFollower()
    const smoothing = { ...defaults, angleSmoothing }
    const az: number[] = [],
      el: number[] = []
    for (const f of replay(loadFixture(clip))) {
      const obs = observe({
        source: f.source,
        face: f.face ?? [],
        pose: f.pose ?? [],
        poseWorld: f.poseWorld ?? [],
        leftHand: [],
        rightHand: [],
        blendshapes: [],
      })
      follower.observe(
        1,
        f.time * 1000,
        estimators.placement.sample(obs),
        estimators.viewpoint.sample(obs),
      )
      const { azimuth, elevation } = follower.update(f.time * 1000, 1 / 15, true, smoothing)
      if (clip === 'test' || (16 <= f.time && f.time <= 18)) az.push((azimuth * 180) / Math.PI)
      if (clip === 'test' || (10 <= f.time && f.time <= 11)) el.push((elevation * 180) / Math.PI)
    }
    const p = (xs: number[]) => {
      const sorted = xs.map((x) => (clip === 'test' ? Math.abs(x) : x)).sort((a, b) => a - b)
      return clip === 'test'
        ? sorted[Math.ceil(sorted.length * 0.95) - 1]
        : (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
    }
    console.info(clip, 'degrees', p(az), p(el))
    if (clip === 'test') {
      expect(p(az)).toBeLessThanOrEqual(5)
      expect(p(el)).toBeLessThanOrEqual(5)
    } else {
      expect(p(az)).toBeGreaterThanOrEqual(minOrbit)
      expect(p(el)).toBeGreaterThanOrEqual(15)
    }
  },
)

it('calibrates angle independently, holds on body loss, and reacquires only with confidence', () => {
  const f = new ViewpointFollower()
  const neutral = {
    shoulderWidth: 3,
    shoulderDepthRatio: 0,
    shoulderToFaceX: 0,
    shoulderToFaceY: -2,
    shoulderVisibility: 0.99,
  }
  const moved = {
    shoulderWidth: 0.5,
    shoulderDepthRatio: 0.8,
    shoulderToFaceX: 4,
    shoulderToFaceY: 3,
    shoulderVisibility: 0.99,
  }
  for (let i = 0; i < 15; i++) f.observe(1, i, sample(0), null)
  expect(f.ready).toBe(true)
  expect(f.angleReady).toBe(false)
  for (let i = 0; i < 14; i++) f.observe(1, 20 + i, sample(0), neutral)
  f.observe(1, 35, sample(0), { ...neutral, shoulderVisibility: 0.49 })
  f.observe(1, 36, sample(0), neutral)
  expect(f.angleReady).toBe(false)
  for (let i = 0; i < 14; i++) f.observe(1, 40 + i, sample(0), neutral)
  f.observe(1, 100, sample(0), { ...moved, shoulderVisibility: 0.55 })
  const { azimuth, elevation } = f.update(100, 0.4, true, { positionSmoothing: 0, angleSmoothing: 1.6 })
  expect(azimuth).toBeCloseTo((Math.PI / 3) * (1 - Math.exp(-0.25)), 8)
  expect(elevation).toBeCloseTo((Math.PI / 4) * (1 - Math.exp(-0.25)), 8)
  expect(f.update(100, 0.01, true, { positionSmoothing: 1, angleSmoothing: 0 })).toMatchObject({
    azimuth: Math.PI / 3, elevation: Math.PI / 4,
  })
  f.observe(1, 1300, sample(0.1), null)
  const held = f.update(1600, 1, true, defaults).azimuth
  f.observe(1, 2100, sample(0.1), { ...moved, shoulderVisibility: 0.55 })
  expect(f.update(2100, 0.01, true, defaults).azimuth).toBeCloseTo(held / 2, 8)
  expect(f.update(2600, 0.01, true, defaults)).toMatchObject({ azimuth: 0, elevation: 0 })
  f.observe(1, 2610, sample(0.1), moved)
  expect(f.update(2610, 0.1, true, defaults).azimuth).toBeGreaterThan(0)
  expect(f.update(2620, 0.1, false, defaults)).toMatchObject({ azimuth: 0, elevation: 0, confidence: 0 })
  f.observe(2, 2700, sample(0), moved)
  expect(f.angleReady).toBe(false)
})
