export class FramePacer {
  lastTime = -Infinity
  private interval = 0
  private next = -Infinity

  admit(now: number, fps: number | null, submit?: (timestamp: number) => boolean) {
    const interval = fps === null ? 0 : 1000 / fps
    if (interval !== this.interval) {
      this.interval = interval
      this.next = Math.max(now, this.lastTime + interval)
    }
    if (now < this.next) return false
    if (submit && !submit(now)) {
      // Retry next tick, but don't shorten the following period to catch up.
      this.next = -Infinity
      return false
    }

    // Preserve phase across rAF rounding, but discard missed periods after a long gap.
    this.next = this.next === -Infinity || now - this.lastTime >= 2 * interval
      ? now + interval
      : Math.max(now, this.next + interval)
    this.lastTime = now
    return true
  }
}
