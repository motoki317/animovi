import type { TrackingEnvelope } from '../lib/tracking/pipeline'
import type { PipelineStatus } from '../lib/tracking/controller'
import { create } from 'zustand'
import type { HolisticResult } from '../lib/solver/holistic-solver'
import type { RawLandmarks } from '../lib/worker/protocol'
import type { AppliedRotations } from '../lib/vrm/tracking-bridge'

export type PipelineState = 'idle' | 'initializing' | 'waiting-video' | 'tracking' | 'error'

export interface DebugData {
  counts: TrackingEnvelope['counts']
  blendshapes?: TrackingEnvelope['blendshapes']
  rawLandmarks?: RawLandmarks
  /**
   * Rotations that the bridge wrote in its last update. They differ from
   * `solved` by smoothing and the boneSign correction. Set only when
   * stickFigureEnabled is true.
   */
  appliedRotations?: AppliedRotations
  solved: HolisticResult | null
  performance: {
    fps: number
    frameTimeMs: number
  }
  lastUpdateTime: number
}

interface TrackingState {
  pipelineState: PipelineState
  pipelineStatus: PipelineStatus | null
  error: Error | null
  debugData: DebugData | null
  debugEnabled: boolean
  stickFigureEnabled: boolean
  setDebugData: (data: DebugData) => void
  setDebugEnabled: (enabled: boolean) => void
  setStickFigureEnabled: (enabled: boolean) => void
}

export const useTrackingStore = create<TrackingState>((set) => ({
  pipelineState: 'idle',
  pipelineStatus: null,
  error: null,
  debugData: null,
  debugEnabled: false,
  stickFigureEnabled: false,
  setDebugData: (debugData) => set({ debugData }),
  setDebugEnabled: (debugEnabled) => set({ debugEnabled }),
  setStickFigureEnabled: (stickFigureEnabled) => set({ stickFigureEnabled }),
}))
