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
    expect(state.handTrackingEnabled).toBe(true)
  })

  const lighting = { light: 1, ambient: 0, sunYaw: -55, sunPitch: 40, shadows: 0.5, ao: 0 }
  it.each([
    ['keeps the lower bounds', { light: 0, ambient: 0, sunYaw: -180, sunPitch: -30, shadows: 0, ao: 0 }, {}],
    ['keeps the upper bounds', { light: 2, ambient: 1, sunYaw: 180, sunPitch: 90, shadows: 1, ao: 1 }, {}],
    ['keeps steps that floats cannot hold exactly', { light: 0.7, ambient: 0.25, shadows: 0.65, ao: 0.65 }, lighting],
    ['resets values below the range', { light: -0.05, ambient: -0.05, sunYaw: -185, sunPitch: -35, shadows: -0.05, ao: -0.05 }, null],
    ['resets values above the range', { light: 2.05, ambient: 1.05, sunYaw: 185, sunPitch: 95, shadows: 1.05, ao: 1.05 }, null],
    ['resets values between steps', { light: 0.03, ambient: 0.03, sunYaw: 1e-15, sunPitch: -1e-15, shadows: 0.03, ao: 0.03 }, null],
    ['resets values that are not numbers', { light: '1', ambient: null, sunYaw: '10', sunPitch: '10', shadows: '1', ao: '1' }, null],
  ])('%s', async (_, state, base) => {
    localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state }))
    await useSettingsStore.persist.rehydrate()
    expect(useSettingsStore.getState()).toMatchObject(base ? { ...base, ...state } : lighting)
  })

  it('resets an invalid slider value without its valid neighbors', async () => {
    localStorage.setItem('animovi-settings', JSON.stringify({ version: 1, state: { light: 0.03, ambient: 0.7, sunYaw: -179, sunPitch: 5 } }))
    await useSettingsStore.persist.rehydrate()
    expect(useSettingsStore.getState()).toMatchObject({ ...lighting, ambient: 0.7, sunPitch: 5 })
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
    useSettingsStore.setState({ cameraFollow: 'off' })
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
})
