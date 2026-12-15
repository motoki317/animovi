import { describe, it, expect, beforeEach } from 'vitest'
import { useSettingsStore } from './settings-store'

describe('useSettingsStore', () => {
  beforeEach(() => {
    useSettingsStore.setState(useSettingsStore.getInitialState(), true)
  })

  it('should initialize with default values', () => {
    const state = useSettingsStore.getState()

    expect(state.light).toBe(1)
    expect(state.ambient).toBe(0)
    expect(state.smoothing).toBe(0.7)
    expect(state.trackingFps).toBe(10)
    expect(state.drawingFps).toBeNull()
    expect(state.faceTrackingEnabled).toBe(true)
    expect(state.poseTrackingEnabled).toBe(true)
    expect(state.handTrackingEnabled).toBe(false)
  })

  it.each([
    [{}, 1, 0],
    [{ light: '1', ambient: null }, 1, 0],
    [{ light: -0.05, ambient: 1.05 }, 1, 0],
    [{ light: 2.05, ambient: -0.05 }, 1, 0],
    [{ light: 0.03, ambient: 0.7 }, 1, 0.7],
    [{ light: 0, ambient: 1 }, 0, 1],
    [{ light: 2, ambient: 0.25 }, 2, 0.25],
  ] as const)('restores valid lighting settings independently: %o', async (state, light, ambient) => {
    localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state }))
    await useSettingsStore.persist.rehydrate()
    expect(useSettingsStore.getState()).toMatchObject({ light, ambient })
  })

  it.each([
    [{}, -55, 40],
    [{ sunYaw: -180, sunPitch: 90 }, -180, 90],
    [{ sunYaw: 180, sunPitch: -30 }, 180, -30],
    [{ sunYaw: -185, sunPitch: 95 }, -55, 40],
    [{ sunYaw: 181, sunPitch: -35 }, -55, 40],
    [{ sunYaw: 1e-15, sunPitch: -1e-15 }, -55, 40],
    [{ sunYaw: -179, sunPitch: 5 }, -55, 5],
    [{ sunYaw: 0, sunPitch: '10' }, 0, 40],
  ] as const)('restores valid sun angles independently: %o', async (state, sunYaw, sunPitch) => {
    localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state }))
    await useSettingsStore.persist.rehydrate()
    expect(useSettingsStore.getState()).toMatchObject({ sunYaw, sunPitch })
  })

  it.each([[0, 0], [0.65, 0.65], [1, 1], [-0.05, 0.5], [1.05, 0.5], [0.03, 0.5], ['1', 0.5]])(
    'restores shadow strength %s as %s', async (saved, expected) => {
      localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state: { shadows: saved } }))
      await useSettingsStore.persist.rehydrate()
      expect(useSettingsStore.getState().shadows).toBe(expected)
    },
  )

  it.each([[0.65, 0.65], [1, 1], [-0.05, 0], [1.05, 0], [0.03, 0]])(
    'restores AO strength %s as %s', async (saved, expected) => {
      localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state: { ao: saved } }))
      await useSettingsStore.persist.rehydrate()
      expect(useSettingsStore.getState().ao).toBe(expected)
    },
  )

  it('should update smoothing', () => {
    useSettingsStore.getState().setSlider('smoothing', 0.8)

    expect(useSettingsStore.getState().smoothing).toBe(0.8)
  })

  it('should toggle face tracking', () => {
    useSettingsStore.getState().setFaceTrackingEnabled(false)

    expect(useSettingsStore.getState().faceTrackingEnabled).toBe(false)
  })

  it('should update background settings', () => {
    useSettingsStore.getState().setBackgroundType('transparent')
    useSettingsStore.getState().setBackgroundColor('#00ff00')

    const state = useSettingsStore.getState()
    expect(state.backgroundType).toBe('transparent')
    expect(state.backgroundColor).toBe('#00ff00')
  })

  it.each([
    [0, 30, 60, 0.5, 10, null, 0.7],
    [1, 30, 60, 0.5, 10, null, 0.7],
    [1, 15, 30, 0.3, 15, 30, 0.3],
    [2, 11, 60, 0.5, 11, 60, 0.5],
    [2, 5, 15, 0, 5, 15, 0],
    [2, 20, 120, 0.9, 20, 120, 0.9],
    [2, 4, 10, -0.1, 10, null, 0.7],
    [2, 21, 125, 1, 10, null, 0.7],
    [2, 7.5, 24, 0.35, 10, null, 0.7],
    [2, '15', '30', '0.3', 10, null, 0.7],
    [2, 30, null, 0.4, 10, null, 0.4],
  ])('restores v%i tracking %s, drawing %s and smoothing %s', async (version, trackingFps, drawingFps, smoothing, tracking, drawing, amount) => {
    const state = { trackingFps, drawingFps, smoothing }
    localStorage.setItem('animovi-settings', JSON.stringify({ version, state }))
    await useSettingsStore.persist.rehydrate()
    expect(useSettingsStore.getState()).toMatchObject({ trackingFps: tracking, drawingFps: drawing, smoothing: amount })
  })

  it('migrates unrelated settings without restoring legacy camera values', async () => {
    localStorage.setItem('animovi-settings', JSON.stringify({ version: 0, state: {
      cameraY: 3, cameraZ: 4, cameraAutoFrame: false, drawingFps: 25, lastVrmId: 9,
    } }))
    await useSettingsStore.persist.rehydrate()
    const stored = JSON.parse(localStorage.getItem('animovi-settings')!)
    expect(stored.version).toBe(2)
    expect(stored.state).toMatchObject({ drawingFps: 25, lastVrmId: 9, cameraFraming: null })
    for (const key of ['cameraY', 'cameraZ', 'cameraAutoFrame']) expect(stored.state).not.toHaveProperty(key)
  })

  it.each([{distance: 0}, {azimuth: null}, {polar: Math.PI}, {offset: [0, 0]}, {offset: [1, 2, '3']}])('rejects malformed stored framing %o', async (invalid) => {
    localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state: {cameraFraming: {
      distance: 2, polar: 1, azimuth: 1, offset: [0,0,0], ...invalid,
    }} }))
    await useSettingsStore.persist.rehydrate()
    expect(useSettingsStore.getState().cameraFraming).toBeNull()
  })

  it('defaults to position follow without discarding a version-1 framing', async () => {
    const cameraFraming = { azimuth: 1, polar: 2, offset: [0, 1, 0], distance: 3 }
    localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state: { cameraFraming } }))
    await useSettingsStore.persist.rehydrate()
    expect(useSettingsStore.getState()).toMatchObject({ cameraFollow: 'position', cameraFraming })
    useSettingsStore.getState().setCameraFollow('off')
    expect(JSON.parse(localStorage.getItem('animovi-settings')!).state.cameraFollow).toBe('off')
  })

  it.each(['position', 'off', 'position-and-angle'])('preserves a saved %s follow mode', async cameraFollow => {
    localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state: { cameraFollow } }))
    await useSettingsStore.persist.rehydrate()
    expect(useSettingsStore.getState().cameraFollow).toBe(cameraFollow)
  })

  it.each([
    [0.65, 1.25, 0.65, 1.25],
    [1.05, 0.81, 0.30, 0.80],
    [0.11, -1, 0.30, 0.80],
  ])('restores saved follow smoothing (%s, %s) only on the slider scale', async (positionSmoothing, angleSmoothing, position, angle) => {
    localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state: { positionSmoothing, angleSmoothing } }))
    await useSettingsStore.persist.rehydrate()
    expect(useSettingsStore.getState()).toMatchObject({ positionSmoothing: position, angleSmoothing: angle })
  })

  it('should toggle panel visibility', () => {
    useSettingsStore.getState().setPanelVisible(false)
    expect(useSettingsStore.getState().panelVisible).toBe(false)

    useSettingsStore.getState().togglePanel()
    expect(useSettingsStore.getState().panelVisible).toBe(true)
  })

  it('should update tracking FPS', () => {
    useSettingsStore.getState().setSlider('trackingFps', 15)
    expect(useSettingsStore.getState().trackingFps).toBe(15)
  })

  it('should update drawing FPS', () => {
    useSettingsStore.getState().setDrawingFps(30)
    expect(useSettingsStore.getState().drawingFps).toBe(30)
  })

  it('should initialize lastVrmId as null', () => {
    expect(useSettingsStore.getState().lastVrmId).toBeNull()
  })

  it('should update lastVrmId', () => {
    useSettingsStore.getState().setLastVrmId(42)
    expect(useSettingsStore.getState().lastVrmId).toBe(42)
  })

  it('should clear lastVrmId to null', () => {
    useSettingsStore.getState().setLastVrmId(42)
    useSettingsStore.getState().setLastVrmId(null)
    expect(useSettingsStore.getState().lastVrmId).toBeNull()
  })

  it('does not persist the background image URL', () => {
    useSettingsStore.getState().setBackgroundType('image')
    useSettingsStore.getState().setBackgroundImageUrl('blob:http://localhost/bg')

    const stored = JSON.parse(localStorage.getItem('animovi-settings')!)
    expect(stored.state.backgroundType).toBe('image')
    expect(stored.state).not.toHaveProperty('backgroundImageUrl')
  })

  it('ignores a background image URL stored by an earlier version', async () => {
    localStorage.setItem('animovi-settings', JSON.stringify({
      state: { backgroundType: 'image', backgroundImageUrl: 'blob:http://localhost/dead' },
      version: 0,
    }))

    await useSettingsStore.persist.rehydrate()

    expect(useSettingsStore.getState().backgroundType).toBe('image')
    expect(useSettingsStore.getState().backgroundImageUrl).toBeUndefined()
  })
})
