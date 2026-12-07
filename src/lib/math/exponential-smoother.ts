import { MathUtils, Quaternion } from 'three'

export function responseTime(responsiveness: number) {
  return -(1 / 30) / Math.log1p(-responsiveness)
}

export function timeAlpha(dt: number, tau: number) {
  return tau === 0 ? 1 : -Math.expm1(-dt / tau)
}

export const lerpScalar = MathUtils.lerp

export function slerpRotation(current: Quaternion, target: Quaternion, alpha: number) {
  return current.clone().slerp(target, alpha)
}

export interface ExponentialSmootherOptions {
  responsiveness?: number
}

export class ExponentialSmoother {
  private estimate: number | null = null
  /** The fraction of the gap to each new sample that the estimate closes, from 0 to 1. */
  responsiveness: number

  constructor(options: ExponentialSmootherOptions = {}) {
    this.responsiveness = options.responsiveness ?? 0.5
  }

  update(value: number): number {
    if (this.estimate === null) {
      this.estimate = value
      return value
    }

    this.estimate = lerpScalar(this.estimate, value, this.responsiveness)
    return this.estimate
  }
}
