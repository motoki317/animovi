import { useEffect, useRef, useCallback, useMemo } from 'react'
import type { VRM } from '@pixiv/three-vrm'
import { smoothingControl, trackingRate } from '../lib/tracking-controls'
import { startPipeline } from '../lib/tracking/controller'
import type { CameraBase } from '../lib/camera/compose-camera'
import { Engine, type OnCamera } from '../lib/engine/engine'
import { useSettingsStore } from '../stores/settings-store'
import { AvatarAdapter, trackingParts, type TrackingChannels } from '../lib/avatar/avatar-driver'
import { ViewpointFollower } from '../lib/camera/viewpoint-follower'
import { isVideoReady, waitForVideoReady } from '../lib/capture/video-readiness'
import { useTrackingStore } from '../stores/tracking-store'
import { trackingProfiler } from '../lib/perf/profiler-instances'

export interface UseVRMTrackingOptions extends TrackingChannels {
  vrm: VRM | null
  videoRef: React.RefObject<HTMLVideoElement | null>
  source?: MediaStream | string | null
  captureFailed?: boolean
  /** Default: true. */
  enabled?: boolean
  /** Range and default: {@link smoothingControl}. */
  smoothing?: number
  /** Target submissions per second. Range and default: {@link trackingRate}. */
  targetFps?: number
}

export interface UseVRMTrackingResult {
  follower: ViewpointFollower
  capabilities?: AvatarAdapter['expressions']['capabilities']
  updateAvatar: (now: number, dt: number, base: CameraBase, onCamera?: OnCamera) => void
  isTracking: boolean
  isInitializing: boolean
  isWaitingForVideo: boolean
  error: Error | null
  /** Restarts the frame loop after stop(). Does nothing before init finishes. */
  start: () => void
  stop: () => void
}

class VideoReadinessError extends Error {}

export function useVRMTracking(options: UseVRMTrackingOptions): UseVRMTrackingResult {
  const {
    vrm,
    videoRef,
    source,
    captureFailed,
    enabled = true,
    poseTracking = true,
    handTracking = true,
  } = options

  const state = useTrackingStore((s) => s.pipelineState)
  const error = useTrackingStore((s) => s.error)
  const settings = useRef(options)
  settings.current = options
  const controls = useRef<{ start(): void; stop(): void } | null>(null)
  const stopForCaptureFailure = useRef<(() => void) | null>(null)
  const follower = useMemo(() => new ViewpointFollower(), [])
  const driver = useMemo(() => vrm ? new AvatarAdapter(vrm, follower) : null, [vrm, follower])
  const engine = useMemo(() => driver?.engine ?? new Engine([], { presets: [], customs: [], lookAt: 'none' }, null, follower), [driver, follower])
  const updateAvatar = useCallback((now: number, dt: number, base: CameraBase, onCamera?: OnCamera) => {
    const { cameraFollow, positionSmoothing, angleSmoothing } = useSettingsStore.getState()
    const frame = engine.draw(now, dt, { base, cameraFollow, positionSmoothing, angleSmoothing,
      smoothing: settings.current.smoothing ?? smoothingControl.initial, parts: trackingParts(settings.current) }, onCamera)
    driver?.apply(frame.driver)
  }, [driver, engine])
  const sequence = useRef(0)
  const epoch = useRef(0)
  useEffect(() => {
    if (enabled) epoch.current++
  }, [enabled, source])

  useEffect(() => {
    const video = videoRef.current
    if (!enabled || !driver || !video || settings.current.captureFailed) return
    let active = true
    let paused = false
    let videoWait: AbortController | undefined
    let generation = 0
    let raf: number | undefined
    let lastSubmit = 0
    let lastResult: number | undefined
    const set = useTrackingStore.setState
    function loop(timestamp: number) {
      raf = requestAnimationFrame(loop)
      const interval = 1000 / (settings.current.targetFps ?? trackingRate.initial)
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
    function fail(error: Error) {
      active = false
      stopLoop()
      controls.current = null
      set({ pipelineState: 'error', error })
    }
    function dispose() {
      active = false
      controller.close()
      videoWait?.abort()
      stopLoop()
      controls.current = null
      stopForCaptureFailure.current = null
      set({ pipelineState: 'idle', pipelineStatus: null, error: null, debugData: null })
    }
    const controller = startPipeline(
      poseTracking || handTracking ? 'holistic' : 'face',
      epoch.current,
      {
        status(pipelineStatus) {
          generation++
          videoWait?.abort()
          stopLoop()
          controls.current = null
          set({ pipelineState: 'initializing', pipelineStatus, error: null, debugData: null })
        },
        async ready() {
          if (settings.current.captureFailed) {
            dispose()
            return
          }
          const owner = generation
          if (!isVideoReady(video)) {
            videoWait = new AbortController()
            set({ pipelineState: 'waiting-video' })
            try {
              await waitForVideoReady(video, { timeout: 30000, signal: videoWait.signal })
            } catch (err) {
              if (active && owner === generation) {
                controller.close()
                fail(new VideoReadinessError(String(err)))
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
        error(reason) {
          fail(new Error(reason))
        },
        result(envelope) {
          if (!active || paused) return
          const { counts, raw, timings } = envelope
          if (process.env.NODE_ENV === 'development' && envelope.frame.face) {
            Object.assign(envelope.frame.face.blendshapes, window.animoviBlendshapes)
          }
          if (!driver.engine.observe(envelope.streamEpoch, envelope.seq, envelope.frame, poseTracking)) return
          trackingProfiler.markFrame()
          for (const [stage, timing] of Object.entries(timings))
            trackingProfiler.record(stage, timing.lastMs)
          const now = performance.now()
          const elapsed = lastResult === undefined ? 0 : now - lastResult
          lastResult = now
          const { debugEnabled, stickFigureEnabled, setDebugData } = useTrackingStore.getState()
          if (debugEnabled || stickFigureEnabled)
            setDebugData({
              counts,
              rawLandmarks: raw,
              blendshapes: driver.blendshapes,
              appliedRotations: { ...driver.snapshot },
              performance: { fps: elapsed > 0 ? 1000 / elapsed : 0, frameTimeMs: elapsed },
              lastUpdateTime: Date.now(),
            })
        },
      },
      sequence,
    )
    stopForCaptureFailure.current = () => {
      const { pipelineState, error } = useTrackingStore.getState()
      if (pipelineState === 'initializing' || (error && !(error instanceof VideoReadinessError))) return
      dispose()
    }
    return dispose
  }, [enabled, source, videoRef, driver, poseTracking, handTracking])

  useEffect(() => {
    if (captureFailed) stopForCaptureFailure.current?.()
  }, [captureFailed])

  const start = useCallback(() => controls.current?.start(), [])
  const stop = useCallback(() => controls.current?.stop(), [])
  return {
    follower,
    capabilities: driver?.expressions.capabilities,
    updateAvatar,
    isTracking: state === 'tracking',
    isInitializing: state === 'initializing',
    isWaitingForVideo: state === 'waiting-video',
    error: captureFailed && error instanceof VideoReadinessError ? null : error,
    start,
    stop,
  }
}

declare global {
  interface Window {
    animoviBlendshapes?: Record<string, number>
  }
}
