import { PipelineProfiler, SAMPLE_WINDOW } from './pipeline-profiler'

const empty = {
  requests: 0, results: 0, busy: 0, noImage: 0, replaced: 0,
  draws: 0, fresh: 0, early: 0, fence: 0, lost: 0,
}
type Outcome = keyof typeof empty
const events = Object.keys(empty) as Outcome[]

// At 120 Hz a window of 60 events misses half the second. Keep the open bin outside the completed window.
const bucket = (now: number) => Math.floor(now * SAMPLE_WINDOW / 1000)

export class FrameOutcomes {
  private bins = Array.from({ length: SAMPLE_WINDOW + 1 }, () => ({ index: -Infinity, ...empty }))
  private ages = new PipelineProfiler()
  private latest?: { seq: number; timestamp: number; received: number }
  private drawnSeq?: number

  reset() {
    for (const bin of this.bins) bin.index = -Infinity
    this.ages.reset()
    this.latest = undefined
    this.drawnSeq = undefined
  }

  count(event: Outcome, now: number) {
    const index = bucket(now)
    const bin = this.bins[index % this.bins.length]
    if (bin.index !== index) {
      bin.index = index
      Object.assign(bin, empty)
    }
    bin[event]++
  }

  result(seq: number, timestamp: number, received: number) {
    if (this.latest) {
      if (this.latest.seq !== this.drawnSeq) this.count('replaced', received)
      this.ages.record('gap', received - this.latest.received, received)
    }
    this.latest = { seq, timestamp, received }
    this.count('results', received)
    this.ages.record('reply', received - timestamp, received)
  }

  draw(now: number) {
    this.count('draws', now)
    if (!this.latest) return
    if (this.latest.seq !== this.drawnSeq) this.count('fresh', now)
    this.drawnSeq = this.latest.seq
    this.ages.record('pose', now - this.latest.timestamp, now)
  }

  read(now = performance.now()) {
    const totals = { ...empty }
    const end = bucket(now)
    for (const bin of this.bins) {
      if (bin.index < end - SAMPLE_WINDOW || bin.index >= end) continue
      for (const event of events) totals[event] += bin[event]
    }
    return {
      ...totals,
      reply: this.ages.latency('reply', now), gap: this.ages.latency('gap', now), pose: this.ages.latency('pose', now),
    }
  }
}
