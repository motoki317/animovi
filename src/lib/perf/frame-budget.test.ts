import { expect, it } from 'vitest'
import { frameBudgetMs } from './frame-budget'

it('gives each frame 1000 / target fps milliseconds', () => {
  expect(frameBudgetMs(10, 16.7)).toBe(100)
  expect(frameBudgetMs(60, 8.3)).toBeCloseTo(16.67, 2)
})

it('takes the display period from the shortest frame when drawing follows the display', () => {
  expect(frameBudgetMs(null, 8.3)).toBe(8.3)
  expect(frameBudgetMs(null, null)).toBeNull()
})

it('keeps a slow display-following loop within a 60 Hz budget', () => {
  expect(frameBudgetMs(null, 54)).toBeCloseTo(16.67, 2)
})
