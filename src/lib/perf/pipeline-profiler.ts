export interface StageTiming {
  lastMs: number
  avgMs: number
  maxMs: number
}

export interface StageTimings {
  [stageName: string]: StageTiming
}

export const SAMPLE_WINDOW = 60
// Five periods at the slowest Tracking FPS (5), so a stage that runs at any Tracking FPS keeps
// its samples, while a stopped one (tracking off, no GPU timer) leaves the panel within a second.
const STALE_MS = 1000

interface StageData {
  updated: number
  startTime: number | null
  samples: number[]
}

export class PipelineProfiler {
  private stages: Map<string, StageData> = new Map()
  private frameTimes: number[] = []
  private lastFrameTime: number | null = null

  constructor(private windowSize = SAMPLE_WINDOW) {}

  reset() {
    this.stages.clear()
    this.frameTimes.length = 0
    this.lastFrameTime = null
  }

  private stage(name: string) {
    let data = this.stages.get(name)
    if (!data) {
      data = { startTime: null, samples: [], updated: -Infinity }
      this.stages.set(name, data)
    }
    return data
  }

  begin(stage: string): void {
    this.stage(stage).startTime = performance.now()
  }

  /** Does nothing when no begin() is open for the stage. */
  end(stage: string): void {
    const data = this.stages.get(stage)
    if (!data || data.startTime === null) return

    const now = performance.now()
    const elapsed = now - data.startTime
    data.startTime = null
    this.record(stage, elapsed, now)
  }

  record(stage: string, elapsed: number, now = performance.now()): void {
    const data = this.stage(stage)
    if (now - data.updated >= STALE_MS) data.samples.length = 0
    data.updated = now
    data.samples.push(elapsed)
    if (data.samples.length > this.windowSize) {
      data.samples.shift()
    }
  }

  // Sort only on debug reads, not on each record() call.
  latency(stage: string, now: number) {
    const data = this.stages.get(stage)
    if (!data || now - data.updated >= STALE_MS) return
    const sorted = data.samples.toSorted((a, b) => a - b)
    return { last: data.samples.at(-1)!, p95: sorted[Math.ceil(sorted.length * 0.95) - 1] }
  }

  getTimings(now = performance.now()): StageTimings {
    const result: StageTimings = {}
    for (const [name, data] of this.stages) {
      if (now - data.updated >= STALE_MS) continue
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
  markFrame(now: number): void {
    if (this.lastFrameTime !== null) {
      this.frameTimes.push(now - this.lastFrameTime)
      if (this.frameTimes.length > this.windowSize) {
        this.frameTimes.shift()
      }
    }
    this.lastFrameTime = now
  }

  /** Returns null until markFrame() has run twice. */
  getShortestFrameMs(): number | null {
    return this.frameTimes.length ? Math.min(...this.frameTimes) : null
  }
}
