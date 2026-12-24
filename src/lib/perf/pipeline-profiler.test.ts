import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { PipelineProfiler } from './pipeline-profiler'

describe('PipelineProfiler', () => {
  let profiler: PipelineProfiler
  let mockNow: number

  beforeEach(() => {
    mockNow = 0
    vi.spyOn(performance, 'now').mockImplementation(() => mockNow)
    profiler = new PipelineProfiler()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reports the last, average and maximum of the newest 60 samples of each stage', () => {
    const sample = (stage: string, ms: number) => {
      profiler.begin(stage)
      mockNow += ms
      profiler.end(stage)
    }
    sample('solver', 3)
    for (const ms of [100, 5, 20, ...Array<number>(58).fill(10)]) sample('mediapipe', ms)
    expect(profiler.getTimings()).toEqual({
      solver: { lastMs: 3, avgMs: 3, maxMs: 3 },
      mediapipe: { lastMs: 10, avgMs: (5 + 20 + 58 * 10) / 60, maxMs: 20 },
    })
  })

  it('should return empty timings when no data', () => {
    const timings = profiler.getTimings()
    expect(Object.keys(timings)).toHaveLength(0)
  })

  it('should handle end without begin gracefully', () => {
    profiler.end('unknown')
    const timings = profiler.getTimings()
    expect(Object.keys(timings)).toHaveLength(0)
  })
})

it('stops showing a missing GPU measurement and starts a clean window when it returns', () => {
  const profiler = new PipelineProfiler()
  profiler.record('render', 80, 10)
  expect(profiler.getTimings(1010)).toEqual({})
  profiler.record('render', 3, 1050)
  expect(profiler.getTimings(1100).render.avgMs).toBe(3)
})
