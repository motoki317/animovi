/**
 * Measures GPU time with EXT_disjoint_timer_query_webgl2. CPU timers around
 * renderer.render() see only command submission, not the GPU work it queues.
 * Returns null where the browser hides the extension.
 */
export function createGpuTimer(gl: WebGL2RenderingContext) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  if (!ext) return null
  const pending: WebGLQuery[] = []
  let active: WebGLQuery | null = null

  return {
    begin() {
      // Results arrive a few frames late. A long queue means the GPU lags far behind, so skip a frame.
      if (active || pending.length >= 4) return
      active = gl.createQuery()
      gl.beginQuery(ext.TIME_ELAPSED_EXT, active)
    },
    end() {
      if (!active) return
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      pending.push(active)
      active = null
    },
    /** Reports each finished query in milliseconds, oldest first. */
    poll(report: (ms: number) => void) {
      if (!pending.length) return
      // A disjoint event, such as a GPU clock change, invalidates every query in flight.
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        for (const query of pending.splice(0)) gl.deleteQuery(query)
        return
      }
      while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
        const query = pending.shift()!
        report(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
        gl.deleteQuery(query)
      }
    },
    dispose() {
      if (active) gl.endQuery(ext.TIME_ELAPSED_EXT)
      for (const query of [...pending, active]) if (query) gl.deleteQuery(query)
      pending.length = 0
      active = null
    },
  }
}

export type GpuTimer = NonNullable<ReturnType<typeof createGpuTimer>>
