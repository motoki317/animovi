import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { Vector3 } from 'three'
import { CameraRig } from './camera-rig'
import { DEFAULT_FRAMING, type CameraFraming } from './framing'

const metrics = { unit: 0.5, anchor: new Vector3(0.3, 1.7, -0.2) }
const view: CameraFraming = { azimuth: -1, polar: 1, distance: 4, offset: [1, 0.3, -0.1] }
function expectView(actual: CameraFraming, expected: CameraFraming) {
  for (const key of ['azimuth', 'polar', 'distance'] as const)
    expect(actual[key]).toBeCloseTo(expected[key], 8)
  expected.offset.forEach((v, i) => expect(actual.offset[i]).toBeCloseTo(v, 8))
}

describe('camera rig', () => {
  let rig: CameraRig
  let canvas: HTMLCanvasElement
  let stored: CameraFraming | null
  let applied: CameraFraming | null
  const persist = vi.fn((f: CameraFraming | null) => {
    stored = f
  })
  beforeEach(() => {
    vi.useFakeTimers()
    stored = null
    persist.mockClear()
    canvas = document.createElement('canvas')
    rig = new CameraRig(
      canvas,
      () => stored,
      persist,
      (f) => {
        applied = f
      }
    )
  })
  afterEach(() => {
    rig.dispose()
    vi.useRealTimers()
  })
  function drag() {
    rig.controls.dispatchEvent({ type: 'start' })
    rig.controls.rotateLeft(0.8)
    rig.controls.dispatchEvent({ type: 'end' })
  }

  it('disables input until measured and never writes when applying a view', () => {
    rig.edit('height', 0)
    rig.reset()
    expect(rig.controls.enabled).toBe(false)
    stored = view
    rig.setMetrics(metrics)
    expect(rig.controls.enabled).toBe(true)
    expect(rig.controls.minDistance).toBeCloseTo(0.4)
    expect(rig.controls.maxDistance).toBe(4)
    expectView(applied!, view)
    vi.runAllTimers()
    expect(persist).not.toHaveBeenCalled()
    rig.resize(1.5)
    const { camera, C } = rig.compose()
    expect(camera).not.toBe(rig.base)
    expect(camera.position).toEqual(rig.base.position)
    expect(camera.quaternion.toArray()).toEqual(rig.base.quaternion.toArray())
    expect(C.toArray()).toEqual([0, 0, 0, 1])
    expect(camera.projectionMatrix).toEqual(rig.base.projectionMatrix)
    expect(camera.aspect).toBe(1.5)
    expect(camera.near).toBe(0.05)
  })

  it('keeps a damping-tail write after two quiet ticks, but ignores later programmatic changes', () => {
    rig.setMetrics(metrics)
    drag()
    const end = applied!.azimuth
    for (let i = 0; i < 200; i++) rig.update()
    expect(applied!.azimuth).toBeLessThan(end - 0.5)
    expect(persist).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)
    expect(stored!.azimuth).toBeCloseTo(-0.8, 2)
    rig.controls.rotateLeft(0.9)
    rig.update()
    vi.runAllTimers()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('keeps authority for one quiet tick and preserves the pending snapshot when clean', () => {
    rig.setMetrics(metrics)
    rig.controls.dispatchEvent({ type: 'start' })
    rig.controls.dispatchEvent({ type: 'end' })
    rig.update()
    rig.controls.target.x += 0.3
    rig.update()
    const authorized = applied!
    rig.update()
    rig.update()
    rig.controls.target.x += 0.7
    rig.update()
    vi.advanceTimersByTime(300)
    expectView(stored!, authorized)
    expect(stored!.offset[0]).not.toBe(applied!.offset[0])
  })

  it('recognizes the wheel as a gesture and flushes on pagehide before 300 ms', () => {
    rig.setMetrics(metrics)
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: 5, clientY: 5 }))
    expect(applied!.distance).toBeLessThan(DEFAULT_FRAMING.distance)
    expect(persist).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('pagehide'))
    expectView(stored!, applied!)
    vi.runAllTimers()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('flushes against the old avatar before applying the view to the new one', () => {
    rig.setMetrics(metrics)
    drag()
    const old = applied!
    rig.setMetrics({ unit: 2, anchor: new Vector3(-1, 2, 0) })
    expectView(stored!, old)
    expectView(applied!, old)
    expect(rig.controls.getDistance()).toBeCloseTo(old.distance * 2)
  })

  it('replaces the pending gesture with an explicit slider edit or reset', () => {
    rig.setMetrics(metrics)
    drag()
    const old = applied!
    rig.edit('height', -0.8)
    expectView(stored!, { ...old, offset: [0, -0.8, 0] })
    rig.edit('distance', 5)
    expect(stored!.distance).toBeCloseTo(5)
    drag()
    rig.reset()
    for (let i = 0; i < 50; i++) rig.update()
    vi.runAllTimers()
    expect(stored).toBeNull()
    expectView(applied!, DEFAULT_FRAMING)
    expect(persist).toHaveBeenCalledTimes(3)
  })
})
