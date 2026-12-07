import { describe, it, expect } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import {
  ExponentialSmoother,
  lerpScalar,
  slerpRotation,
  responseTime,
  timeAlpha,
} from './exponential-smoother'

describe('ExponentialSmoother', () => {
  it('returns a value between the previous estimate and the new sample', () => {
    const smoother = new ExponentialSmoother()

    smoother.update(0)
    const smoothed = smoother.update(10)

    expect(smoothed).toBeGreaterThan(0)
    expect(smoothed).toBeLessThan(10)
  })

  it('tracks faster with higher responsiveness', () => {
    const slow = new ExponentialSmoother({ responsiveness: 0.2 })
    const fast = new ExponentialSmoother({ responsiveness: 0.8 })

    slow.update(0)
    fast.update(0)
    const slowResult = slow.update(10)
    const fastResult = fast.update(10)

    expect(fastResult).toBeGreaterThan(slowResult)
  })

  it('returns the first value unsmoothed', () => {
    const smoother = new ExponentialSmoother()

    expect(smoother.update(100)).toBe(100)
  })

  it('keeps its estimate when the responsiveness changes', () => {
    const smoother = new ExponentialSmoother({ responsiveness: 1 })
    smoother.update(0)

    smoother.responsiveness = 0.25

    expect(smoother.update(8)).toBe(2)
  })
})

it.each([30, 60, 120])('matches the 30 Hz response over the same elapsed time at %s Hz', (fps) => {
  const axis = new Vector3(0, 1, 0)
  let q = new Quaternion().setFromAxisAngle(axis, Math.PI - 0.2),
    x = 0
  const end = new Quaternion().setFromAxisAngle(axis, -Math.PI + 0.2)
  for (let i = 0; i < fps / 10; i++) {
    x = lerpScalar(x, 1, timeAlpha(1 / fps, responseTime(0.3)))
    q = slerpRotation(q, end, timeAlpha(1 / fps, responseTime(0.3)))
  }
  expect(x).toBeCloseTo(1 - 0.7 ** 3, 12)
  expect(q.angleTo(end)).toBeCloseTo(0.4 * 0.7 ** 3, 10)
  expect(lerpScalar(0, 1, timeAlpha(0, responseTime(1)))).toBe(1)
})
