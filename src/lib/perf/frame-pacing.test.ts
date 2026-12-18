import { expect, it } from 'vitest'
import { FramePacer } from './frame-pacing'

it.each([5, 10, 15, 20, 60, 120])('keeps steady-state phase at %i fps despite display rounding', fps => {
  const pacer = new FramePacer()
  const tick = (i: number) => pacer.admit(Math.round(i * 10000 / 120) / 10, fps)
  for (let i = 1; i <= 120; i++) tick(i)
  let count = 0
  for (let i = 121; i <= 1320; i++) {
    if (tick(i)) count++
  }
  expect(count).toBeGreaterThanOrEqual(10 * fps - 1)
  expect(count).toBeLessThanOrEqual(10 * fps)
})

it('discards missed periods on resume instead of catching up', () => {
  const pacer = new FramePacer()
  expect(pacer.admit(100, 10)).toBe(true)
  expect(pacer.admit(198, 10)).toBe(false)
  expect(pacer.admit(380, 10)).toBe(true)
  expect(pacer.admit(384, 10)).toBe(false)
  expect(pacer.admit(5099, 10)).toBe(true)
  expect(pacer.admit(5100, 10)).toBe(false)
  expect(pacer.admit(5199, 10)).toBe(true)
})
