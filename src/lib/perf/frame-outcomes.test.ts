import { expect, it } from 'vitest'
import { FrameOutcomes } from './frame-outcomes'

it('counts actual events per second above 60 Hz and expires silent and partial windows', () => {
  const frames = new FrameOutcomes()
  frames.count('busy', 0)
  for (let i = 0; i < 120; i++) frames.draw(i * 1000 / 120)
  frames.count('fence', 950)
  expect(frames.read(1000)).toMatchObject({ draws: 120, fresh: 0, fence: 1, busy: 1, pose: undefined })
  expect(frames.read(1500)).toMatchObject({ draws: 60, fence: 1, busy: 0 })
  expect(frames.read(2000)).toMatchObject({ draws: 0, fence: 0 })
  frames.draw(3000)
  expect(frames.read(3020).draws).toBe(1)
})

it('times the result and each use of its pose from the request, not the previous draw', () => {
  const frames = new FrameOutcomes()
  frames.result(1, 0, 30)
  frames.result(2, 100, 120)
  frames.draw(150)
  frames.draw(160)
  frames.result(3, 200, 210)
  frames.draw(213)
  expect(frames.read(250)).toMatchObject({
    results: 3, draws: 3, fresh: 2, replaced: 1,
    reply: { last: 10, p95: 30 }, pose: { last: 13, p95: 60 }, gap: { last: 90, p95: 90 },
  })
  frames.draw(1500)
  expect(frames.read(1520)).toMatchObject({ results: 0, fresh: 0, reply: undefined, pose: { last: 1300 } })
  frames.reset()
  frames.draw(1600)
  expect(frames.read(1620)).toMatchObject({ results: 0, draws: 1, fresh: 0, replaced: 0, pose: undefined })
})

it('takes the nearest-rank p95 of only the last 60 samples', () => {
  const frames = new FrameOutcomes()
  for (let i = 0; i < 80; i++) {
    frames.result(i + 1, i * 100, i * 100 + (i < 20 ? 90 : i - 19))
  }
  expect(frames.read(8000).reply).toEqual({ last: 60, p95: 57 })
})

it('does not lose a partial bucket on each read at a steady 120 fps', () => {
  const frames = new FrameOutcomes()
  for (let i = 0; i <= 120; i++) frames.draw(i * 1000 / 120)
  expect(frames.read(1001).draws).toBe(120)
})
