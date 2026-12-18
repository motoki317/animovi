import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { PipelineProfiler } from './pipeline-profiler'

describe('PipelineProfiler', () => {
  let profiler: PipelineProfiler
  let mockNow: number

  beforeEach(() => {
    mockNow = 0
    vi.spyOn(performance, 'now').mockImplementation(() => mockNow)
    profiler = new PipelineProfiler(5)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should track a single stage timing', () => {
    profiler.begin('mediapipe')
    mockNow = 10
    profiler.end('mediapipe')

    const timings = profiler.getTimings()
    expect(timings.mediapipe).toBeDefined()
    expect(timings.mediapipe.lastMs).toBe(10)
    expect(timings.mediapipe.avgMs).toBe(10)
  })

  it('should track multiple stages independently', () => {
    profiler.begin('mediapipe')
    mockNow = 8
    profiler.end('mediapipe')

    profiler.begin('solver')
    mockNow = 11
    profiler.end('solver')

    const timings = profiler.getTimings()
    expect(timings.mediapipe.lastMs).toBe(8)
    expect(timings.solver.lastMs).toBe(3)
  })

  it('should compute rolling average over window', () => {
    for (let i = 1; i <= 5; i++) {
      profiler.begin('stage')
      mockNow += i * 10
      profiler.end('stage')
    }

    const timings = profiler.getTimings()
    // Samples are 10, 20, 30, 40, 50.
    expect(timings.stage.avgMs).toBe(30)
  })

  it('should evict old samples beyond window size', () => {
    // Six samples into a window of 5: 100, then five 10s.
    profiler.begin('stage')
    mockNow += 100
    profiler.end('stage')

    for (let i = 0; i < 5; i++) {
      profiler.begin('stage')
      mockNow += 10
      profiler.end('stage')
    }

    const timings = profiler.getTimings()
    expect(timings.stage.avgMs).toBe(10)
  })

  it('should track max timing', () => {
    for (const ms of [5, 20, 10, 15, 8]) {
      profiler.begin('stage')
      mockNow += ms
      profiler.end('stage')
    }

    const timings = profiler.getTimings()
    expect(timings.stage.maxMs).toBe(20)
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
