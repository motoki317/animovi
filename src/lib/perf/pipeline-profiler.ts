/**
 * Per-stage timings in milliseconds over the last `windowSize` samples, and FPS
 * from the intervals between markFrame() calls.
 */

export interface StageTiming {
  lastMs: number
  avgMs: number
  maxMs: number
}

export interface StageTimings {
  [stageName: string]: StageTiming
}

interface StageData {
  startTime: number | null
  samples: number[]
}

export class PipelineProfiler {
  private stages: Map<string, StageData> = new Map()
  private windowSize: number
  private frameTimes: number[] = []
  private lastFrameTime: number | null = null

  constructor(windowSize = 60) {
    this.windowSize = windowSize
  }

  begin(stage: string): void {
    let data = this.stages.get(stage)
    if (!data) {
      data = { startTime: null, samples: [] }
      this.stages.set(stage, data)
    }
    data.startTime = performance.now()
  }

  /** Does nothing when no begin() is open for the stage. */
  end(stage: string): void {
    const data = this.stages.get(stage)
    if (!data || data.startTime === null) return

    const elapsed = performance.now() - data.startTime
    data.startTime = null
    this.record(stage, elapsed)
  }

  record(stage: string, elapsed: number): void {
    const data = this.stages.get(stage) ?? { startTime: null, samples: [] }
    this.stages.set(stage, data)
    data.samples.push(elapsed)
    if (data.samples.length > this.windowSize) {
      data.samples.shift()
    }
  }

  /** Omits stages that have no samples. */
  getTimings(): StageTimings {
    const result: StageTimings = {}
    for (const [name, data] of this.stages) {
      if (data.samples.length === 0) continue
      const lastMs = data.samples[data.samples.length - 1]
      const avgMs = data.samples.reduce((s, v) => s + v, 0) / data.samples.length
      let maxMs = 0
      for (const s of data.samples) {
        if (s > maxMs) maxMs = s
      }
      result[name] = { lastMs, avgMs, maxMs }
    }
    return result
  }

  /** Pass the requestAnimationFrame timestamp where there is one: it falls on vsync, so it does not jitter. */
  markFrame(now = performance.now()): void {
    if (this.lastFrameTime !== null) {
      this.frameTimes.push(now - this.lastFrameTime)
      if (this.frameTimes.length > this.windowSize) {
        this.frameTimes.shift()
      }
    }
    this.lastFrameTime = now
  }

  /** Returns 0 until markFrame() has run twice. */
  getFps(): number {
    if (this.frameTimes.length === 0) return 0
    const avg = this.frameTimes.reduce((s, v) => s + v, 0) / this.frameTimes.length
    return avg > 0 ? 1000 / avg : 0
  }

  /** Returns null until markFrame() has run twice. */
  getShortestFrameMs(): number | null {
    return this.frameTimes.length ? Math.min(...this.frameTimes) : null
  }
}
