// Assumes the display refreshes at least 60 times a second. The cap keeps a GPU-bound
// loop, whose every frame is slow, from passing its own slowness off as the budget.
const SLOWEST_DISPLAY_MS = 1000 / 60

/**
 * The time one frame can take at the target rate. Without a target, drawing
 * follows the display. Because no browser API reports the refresh rate, the
 * shortest frame interval seen stands in for the display period.
 */
export function frameBudgetMs(targetFps: number | null, shortestFrameMs: number | null): number | null {
  if (targetFps) return 1000 / targetFps
  return shortestFrameMs === null ? null : Math.min(shortestFrameMs, SLOWEST_DISPLAY_MS)
}
