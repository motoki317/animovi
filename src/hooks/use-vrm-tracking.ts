import { useEffect, useRef, useCallback } from 'react'
import type { VRM } from '@pixiv/three-vrm'
import { startPipeline } from '../lib/tracking/controller'
import { TrackingBridge } from '../lib/vrm/tracking-bridge'
import { isVideoReady, waitForVideoReady } from '../lib/capture/video-readiness'
import { useTrackingStore } from '../stores/tracking-store'
import { trackingProfiler } from '../lib/perf/profiler-instances'

export interface UseVRMTrackingOptions {
  vrm: VRM | null
  videoRef: React.RefObject<HTMLVideoElement | null>
  source?: MediaStream | string | null
  /** Default: true. */
  enabled?: boolean
  /** 0 to 1. Default: 0.5. */
  smoothing?: number
  /** Default: 30. */
  targetFps?: number
  /** Default: true. */
  faceTracking?: boolean
  /** Default: true. A change restarts MediaPipe. */
  poseTracking?: boolean
  /** Default: true. A change restarts MediaPipe. */
  handTracking?: boolean
}

export interface UseVRMTrackingResult {
  isTracking: boolean
  isInitializing: boolean
  isWaitingForVideo: boolean
  error: Error | null
  /** Restarts the frame loop after stop(). Does nothing before init finishes. */
  start: () => void
  stop: () => void
}

export function useVRMTracking(options: UseVRMTrackingOptions): UseVRMTrackingResult {
  const {
    vrm,
    videoRef,
    source,
    enabled = true,
    smoothing = 0.5,
    faceTracking = true,
    poseTracking = true,
    handTracking = true,
  } = options

  const state = useTrackingStore((s) => s.pipelineState)
  const error = useTrackingStore((s) => s.error)
  const settings = useRef(options)
  settings.current = options
  const controls = useRef<{ start(): void; stop(): void } | null>(null)
  const bridgeRef = useRef<TrackingBridge | null>(null)
  const epoch = useRef(0)
  useEffect(() => {
    if (enabled) epoch.current++
  }, [enabled, source])

  useEffect(() => {
    const video = videoRef.current
    if (!enabled || !vrm || !video) return
    let active = true
    let paused = false
    let generation = 0
    let raf: number | undefined
    let lastSubmit = 0
    let lastResult: number | undefined
    const bridge = new TrackingBridge(vrm, settings.current)
    bridgeRef.current = bridge
    const set = useTrackingStore.setState
    function loop(timestamp: number) {
      raf = requestAnimationFrame(loop)
      const interval = 1000 / (settings.current.targetFps ?? 30)
      const elapsed = timestamp - lastSubmit
      if (elapsed >= interval && isVideoReady(video!)) {
        lastSubmit = timestamp - (elapsed % interval)
        const { debugEnabled, stickFigureEnabled } = useTrackingStore.getState()
        controller.submit(video!, timestamp, debugEnabled || stickFigureEnabled)
      }
    }
    function stopLoop() {
      if (raf !== undefined) cancelAnimationFrame(raf)
      raf = undefined
    }
    function startLoop() {
      if (raf === undefined && !paused) {
        set({ pipelineState: 'tracking' })
        raf = requestAnimationFrame(loop)
      }
    }
    function fail(reason: string) {
      active = false
      stopLoop()
      controls.current = null
      set({ pipelineState: 'error', error: new Error(reason) })
    }
    const controller = startPipeline(
      poseTracking || handTracking ? 'holistic' : 'face',
      epoch.current,
      {
        status(pipelineStatus) {
          generation++
          stopLoop()
          controls.current = null
          set({ pipelineState: 'initializing', pipelineStatus, error: null, debugData: null })
        },
        async ready() {
          const owner = generation
          if (!isVideoReady(video)) {
            set({ pipelineState: 'waiting-video' })
            try {
              await waitForVideoReady(video, { timeout: 30000 })
            } catch (err) {
              if (active && owner === generation) {
                controller.close()
                fail(String(err))
              }
              return
            }
          }
          if (!active || owner !== generation) return
          controls.current = {
            start() {
              paused = false
              startLoop()
            },
            stop() {
              paused = true
              stopLoop()
              set({ pipelineState: 'idle' })
            },
          }
          if (paused) set({ pipelineState: 'idle' })
          else startLoop()
        },
        error: fail,
        result({ frame, counts, raw, blendshapes, timings }) {
          if (!active || paused) return
          trackingProfiler.markFrame()
          for (const [stage, timing] of Object.entries(timings))
            trackingProfiler.record(stage, timing.lastMs)
          trackingProfiler.begin('bridge')
          bridge.update(frame)
          trackingProfiler.end('bridge')
          const now = performance.now()
          const elapsed = lastResult === undefined ? 0 : now - lastResult
          lastResult = now
          const { debugEnabled, stickFigureEnabled, setDebugData } = useTrackingStore.getState()
          if (debugEnabled || stickFigureEnabled)
            setDebugData({
              counts,
              solved: frame,
              rawLandmarks: raw,
              blendshapes,
              appliedRotations: stickFigureEnabled ? bridge.getAppliedRotations() : undefined,
              performance: { fps: elapsed > 0 ? 1000 / elapsed : 0, frameTimeMs: elapsed },
              lastUpdateTime: Date.now(),
            })
        },
      },
    )
    return () => {
      active = false
      controller.close()
      stopLoop()
      bridge.dispose()
      bridgeRef.current = null
      controls.current = null
      set({ pipelineState: 'idle', pipelineStatus: null, error: null, debugData: null })
    }
  }, [enabled, vrm, source, videoRef, poseTracking, handTracking])

  useEffect(() => {
    bridgeRef.current?.setSmoothing(smoothing)
  }, [smoothing])
  useEffect(() => {
    bridgeRef.current?.setOptions({ faceTracking, poseTracking, handTracking })
  }, [faceTracking, poseTracking, handTracking])
  const start = useCallback(() => controls.current?.start(), [])
  const stop = useCallback(() => controls.current?.stop(), [])
  return {
    isTracking: state === 'tracking',
    isInitializing: state === 'initializing',
    isWaitingForVideo: state === 'waiting-video',
    error,
    start,
    stop,
  }
}
