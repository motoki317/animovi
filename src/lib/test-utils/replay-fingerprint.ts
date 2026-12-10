export function replayFingerprint() {
  let count = 0, sum = 0, sumSquares = 0, seed = 1
  const projections = [0, 0, 0, 0, 0, 0]
  // Round the aggregate projections, not individual values: CPU math differences must not invalidate a replay.
  const rounded = (v: number) => Number(v.toPrecision(8))
  return {
    add(v: number) {
      count++
      sum += v
      sumSquares += v * v
      for (let k = 0; k < projections.length; k++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        projections[k] += v * (seed / 0x80000000 - 1)
      }
    },
    result: () => ({ count, sum: rounded(sum), sumSquares: rounded(sumSquares), projections: projections.map(rounded) }),
  }
}
