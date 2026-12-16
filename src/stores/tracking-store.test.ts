import { describe, it, expect, beforeEach } from 'vitest'
import { useTrackingStore, type DebugData } from './tracking-store'

describe('useTrackingStore', () => {
  beforeEach(() => {
    useTrackingStore.setState({
      debugData: null,
      debugEnabled: false,
    })
  })

  it('should initialize with default values', () => {
    const state = useTrackingStore.getState()

    expect(state.debugData).toBeNull()
    expect(state.debugEnabled).toBe(false)
  })

  it('should update debugEnabled state', () => {
    useTrackingStore.getState().setDebugEnabled(true)

    expect(useTrackingStore.getState().debugEnabled).toBe(true)
  })

  it('should update debugData', () => {
    const mockDebugData: DebugData = {
      counts: {face:478, pose:33, leftHand:0, rightHand:0},
    }

    useTrackingStore.getState().setDebugData(mockDebugData)

    expect(useTrackingStore.getState().debugData).toEqual(mockDebugData)
  })
})
