import { it, expect } from 'vitest'
import { MathUtils, Quaternion, Vector3 } from 'three'
import {
  slerpRotation,
  responseTime,
  timeAlpha,
} from './exponential-smoother'

it.each([30, 60, 120])('matches the 30 Hz response over the same elapsed time at %s Hz', (fps) => {
  const axis = new Vector3(0, 1, 0)
  let q = new Quaternion().setFromAxisAngle(axis, Math.PI - 0.2),
    x = 0
  const end = new Quaternion().setFromAxisAngle(axis, -Math.PI + 0.2)
  for (let i = 0; i < fps / 10; i++) {
    x = MathUtils.lerp(x, 1, timeAlpha(1 / fps, responseTime(0.3)))
    q = slerpRotation(q, end, timeAlpha(1 / fps, responseTime(0.3)))
  }
  expect(x).toBeCloseTo(1 - 0.7 ** 3, 12)
  expect(q.angleTo(end)).toBeCloseTo(0.4 * 0.7 ** 3, 10)
  expect(MathUtils.lerp(0, 1, timeAlpha(0, responseTime(1)))).toBe(1)
})
