import { lerp } from 'three/src/math/MathUtils.js'

export class OneEuro {
  private speed?: number
  private previous = 0
  private filtered = 0

  constructor(private cutoff: number, private beta: number) {}

  sample(value: number, dt: number) {
    if (dt <= 0) {
      this.speed = undefined
      this.filtered = value
    } else {
      const alpha = (hz: number) => 1 / (1 + 1 / (2 * Math.PI * hz * dt))
      // A hand can enter the frame at speed. Zero would bias its first few targets toward the entry point.
      const velocity = (value - this.previous) / dt
      this.speed = lerp(this.speed ?? velocity, velocity, alpha(1))
      this.filtered = lerp(this.filtered, value, alpha(this.cutoff + this.beta * Math.abs(this.speed)))
    }
    this.previous = value
    return this.filtered
  }
}
