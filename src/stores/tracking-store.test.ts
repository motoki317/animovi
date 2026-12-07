import { describe, it, expect, beforeEach } from 'vitest'
import { useTrackingStore, type DebugData } from './tracking-store'

describe('useTrackingStore', () => {
  beforeEach(() => {
    useTrackingStore.setState({
      debugData: null,
      debugEnabled: false,
      stickFigureEnabled: false,
    })
  })

  it('should initialize with default values', () => {
    const state = useTrackingStore.getState()

    expect(state.debugData).toBeNull()
    expect(state.debugEnabled).toBe(false)
    expect(state.stickFigureEnabled).toBe(false)
  })

  it('should update stickFigureEnabled state', () => {
    useTrackingStore.getState().setStickFigureEnabled(true)
    expect(useTrackingStore.getState().stickFigureEnabled).toBe(true)
  })

  it('should update debugEnabled state', () => {
    useTrackingStore.getState().setDebugEnabled(true)

    expect(useTrackingStore.getState().debugEnabled).toBe(true)
  })

  it('should update debugData', () => {
    const mockDebugData: DebugData = {
      counts: {face:478, pose:33, leftHand:0, rightHand:0},
      performance: {
        fps: 30,
        frameTimeMs: 33.3,
      },
      lastUpdateTime: 12345,
    }

    useTrackingStore.getState().setDebugData(mockDebugData)

    expect(useTrackingStore.getState().debugData).toEqual(mockDebugData)
  })
})
