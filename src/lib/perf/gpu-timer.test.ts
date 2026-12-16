import { expect, it } from 'vitest'
import { createGpuTimer } from './gpu-timer'

const TIME_ELAPSED_EXT = 0x88bf
const GPU_DISJOINT_EXT = 0x8fbb

/** A WebGL2 context whose timer queries finish when the test says so. */
function fakeGl({ extension = true } = {}) {
  const results = new Map<object, number>()
  const state = { disjoint: false, nextNs: 0, available: true }
  let active: object | null = null
  const gl = {
    QUERY_RESULT: 1,
    QUERY_RESULT_AVAILABLE: 2,
    getExtension: (name: string) =>
      extension && name === 'EXT_disjoint_timer_query_webgl2' ? { TIME_ELAPSED_EXT, GPU_DISJOINT_EXT } : null,
    createQuery: () => ({}),
    deleteQuery: () => {},
    beginQuery: (_target: number, query: object) => { active = query },
    endQuery: () => { results.set(active!, state.nextNs) },
    getParameter: (name: number) => name === GPU_DISJOINT_EXT && state.disjoint,
    getQueryParameter: (query: object, name: number) => name === gl.QUERY_RESULT_AVAILABLE ? state.available : results.get(query),
  }
  return { gl: gl as unknown as WebGL2RenderingContext, state }
}

function frame(timer: NonNullable<ReturnType<typeof createGpuTimer>>, state: { nextNs: number }, ns: number) {
  state.nextNs = ns
  timer.begin()
  timer.end()
}

it('reports finished queries in milliseconds', () => {
  const { gl, state } = fakeGl()
  const timer = createGpuTimer(gl)!
  state.available = false
  frame(timer, state, 23_000_000)
  frame(timer, state, 5_000_000)
  const reported: number[] = []
  timer.poll((ms) => reported.push(ms))
  expect(reported).toEqual([])

  state.available = true
  timer.poll((ms) => reported.push(ms))
  expect(reported).toEqual([23, 5])
})

it('drops queries that a disjoint event invalidated', () => {
  const { gl, state } = fakeGl()
  const timer = createGpuTimer(gl)!
  frame(timer, state, 40_000_000)
  state.disjoint = true
  const reported: number[] = []
  timer.poll((ms) => reported.push(ms))
  state.disjoint = false
  frame(timer, state, 7_000_000)
  timer.poll((ms) => reported.push(ms))
  expect(reported).toEqual([7])
})

it('is unavailable where the browser hides the extension', () => {
  expect(createGpuTimer(fakeGl({ extension: false }).gl)).toBeNull()
})
