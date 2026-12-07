import { timeAlpha, lerpScalar } from '../math/exponential-smoother'
import { estimators } from '../estimation'
import type { PlacementEstimator, PlacementSample } from '../estimation/placement'

export interface PositionFollow {
  k: number
  x: number
  y: number
}
export const BASE_VIEW: Readonly<PositionFollow> = { k: 1, x: 0, y: 0 }

export class ViewpointFollower {
  private epoch?: number
  private stableSamples: PlacementSample[] = []
  private neutral?: PlacementSample
  private lastValid = -Infinity
  private target = BASE_VIEW
  private state = { ...BASE_VIEW }
  private strength = 1

  constructor(private placement: PlacementEstimator = estimators.placement) {}

  get ready() {
    return !!this.neutral
  }

  recenter() {
    this.stableSamples.length = 0
    this.neutral = undefined
    this.target = BASE_VIEW
    this.lastValid = -Infinity
  }

  // Count detector samples here: the render loop can skip or repeat a tracking frame.
  observe(epoch: number, timestamp: number, sample: PlacementSample | null) {
    if (epoch !== this.epoch) {
      this.recenter()
      this.epoch = epoch
    }
    if (!sample) {
      this.stableSamples.length = 0
      return
    }
    if (!this.neutral) {
      const prev = this.stableSamples.at(-1)?.anchor
      if (prev && Math.hypot(sample.anchor.x - prev.x, sample.anchor.y - prev.y) >= 0.02)
        this.stableSamples.length = 0
      this.stableSamples.push(sample)
      if (this.stableSamples.length < 15) return
      const mean = (get: (s: PlacementSample) => number) =>
        this.stableSamples.reduce((sum, s) => sum + get(s), 0) / this.stableSamples.length
      this.neutral = {
        anchor: { x: mean((s) => s.anchor.x), y: mean((s) => s.anchor.y) },
        scale: mean((s) => s.scale),
      }
      this.stableSamples.length = 0
    }
    const { offset, distanceRatio } = this.placement.relativeTo(this.neutral, sample)
    this.target = { k: Math.max(0.4, Math.min(2.5, 1 / distanceRatio)), ...offset }
    this.lastValid = timestamp
    this.strength = 1
  }

  update(now: number, dt: number): Readonly<PositionFollow> {
    const strength = Math.min(1, Math.max(0, (2500 - (now - this.lastValid)) / 1000))
    const target = strength === 1 ? this.target : BASE_VIEW
    const alpha = strength === 1 ? timeAlpha(dt, 0.15) : 1 - strength / (this.strength || 1)
    this.strength = strength
    this.state.k = lerpScalar(this.state.k, target.k, alpha)
    this.state.x = lerpScalar(this.state.x, target.x, alpha)
    this.state.y = lerpScalar(this.state.y, target.y, alpha)
    return this.state
  }
}
