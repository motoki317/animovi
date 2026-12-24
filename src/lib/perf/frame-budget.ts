// Assumes the display refreshes at least 60 times a second. The cap keeps a GPU-bound
// loop, whose every frame is slow, from passing its own slowness off as the budget.
const SLOWEST_DISPLAY_MS = 1000 / 60

/** Without a target, drawing follows the display. No browser API reports its refresh rate, so the shortest frame stands in. */
export function frameBudgetMs(targetFps: number | null, shortestFrameMs: number | null): number | null {
  if (targetFps) return 1000 / targetFps
  return shortestFrameMs === null ? null : Math.min(shortestFrameMs, SLOWEST_DISPLAY_MS)
}
