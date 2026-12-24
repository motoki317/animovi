import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { Vector3 } from 'three'
import { CameraRig } from './camera-rig'
import { composeCamera } from './compose-camera'
import { DEFAULT_FRAMING, type CameraFraming } from './framing'
import { BASE_VIEW, type FollowState } from './viewpoint-follower'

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
  function compose(follow?: Partial<FollowState>) {
    const { camera, C } = composeCamera(rig.cameraBase, { ...BASE_VIEW, ...follow })
    return { camera: rig.applyPose(camera), C }
  }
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
    const { camera, C } = compose()
    expect(camera).not.toBe(rig.base)
    expect(camera.position).toEqual(rig.base.position)
    expect(camera.quaternion.toArray()).toEqual(rig.base.quaternion.toArray())
    expect(C.toArray()).toEqual([0, 0, 0, 1])
    expect(camera.projectionMatrix).toEqual(rig.base.projectionMatrix)
    expect(camera.aspect).toBe(1.5)
    expect(camera.near).toBe(0.05)
  })

  it('projects the head from an orbited, off-center base after dolly, pan and resize', () => {
    stored = { ...view, offset: [0.1, -0.2, 0.1] }
    rig.setMetrics(metrics)
    for (const aspect of [1.7, 0.6]) {
      rig.resize(aspect)
      rig.base.updateMatrixWorld()
      const base = metrics.anchor.clone().project(rig.base)
      const { camera } = compose({ k: 0.7, x: 0.12, y: -0.08, azimuth: 0.4, elevation: 0.2 })
      camera.updateMatrixWorld()
      const p = metrics.anchor.clone().project(camera)
      expect(p.x).toBeCloseTo(base.x + 0.24 / aspect)
      expect(p.y).toBeCloseTo(base.y - 0.16)
      expect(-rig.controls.target.clone().applyMatrix4(camera.matrixWorldInverse).z).toBeCloseTo(1.4)
      expect(compose().camera.position).toEqual(rig.base.position)
    }
    drag()
    compose({ k: 1.8, x: -0.3, y: 0.9 })
    window.dispatchEvent(new Event('pagehide'))
    expectView(stored!, applied!)
    expect(stored!.distance).toBeCloseTo(4)
    const base = stored!
    rig.edit('distance', 5)
    expectView(stored!, { ...base, distance: 5 })
  })

  it('limits dolly at minDistance and pan at the screen edge without moving an off-center base', () => {
    stored = { azimuth: 0, polar: Math.PI / 2, distance: 1, offset: [0.27, 0, 0] }
    rig.setMetrics(metrics)
    const projected = (x: number) => {
      const { camera } = compose({ k: 0.4, x, y: 2 })
      camera.updateMatrixWorld()
      return metrics.anchor.clone().project(camera)
    }
    rig.base.updateMatrixWorld()
    const baseX = metrics.anchor.clone().project(rig.base).x
    expect(baseX).toBeLessThan(-0.9)
    expect(projected(0).x).toBeCloseTo(baseX)
    expect(projected(2).x).toBeCloseTo(0.9)
    expect(projected(0).y).toBeCloseTo(0.9)
    expect(compose({ k: 0.4, x: 0, y: 0 }).camera.position.z - metrics.anchor.z).toBeCloseTo(rig.controls.minDistance)
  })

  it.each([[4, 0, 0], [0, 0, -5]])('pans relative to the target for an offscreen or occluded head', (x, y, z) => {
    stored = { azimuth: 0, polar: Math.PI / 2, distance: 3, offset: [x, y, z] }
    rig.setMetrics(metrics)
    const { camera } = compose({ k: 0.5, x: -0.2, y: 0.1 })
    const h = 0.75 * Math.tan(Math.PI / 12)
    expect(camera.position.x - rig.base.position.x).toBeCloseTo(0.4 * h)
    expect(camera.position.y - rig.base.position.y).toBeCloseTo(-0.2 * h)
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
