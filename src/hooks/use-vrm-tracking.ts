import { useEffect, useRef, useCallback, useMemo } from 'react'
import type { VRM } from '@pixiv/three-vrm'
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
  /** Default: true. */
  enabled?: boolean
  /** 0 to 1. Default: 0.5. */
  smoothing?: number
  /** Default: 30. */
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

export function useVRMTracking(options: UseVRMTrackingOptions): UseVRMTrackingResult {
  const {
    vrm,
    videoRef,
    source,
    enabled = true,
    poseTracking = true,
    handTracking = true,
  } = options

  const state = useTrackingStore((s) => s.pipelineState)
  const error = useTrackingStore((s) => s.error)
  const settings = useRef(options)
  settings.current = options
  const controls = useRef<{ start(): void; stop(): void } | null>(null)
  const follower = useMemo(() => new ViewpointFollower(), [])
  const driver = useMemo(() => vrm ? new AvatarAdapter(vrm, follower) : null, [vrm, follower])
  const engine = useMemo(() => driver?.engine ?? new Engine([], { presets: [], customs: [], lookAt: 'none' }, null, follower), [driver, follower])
  const updateAvatar = useCallback((now: number, dt: number, base: CameraBase, onCamera?: OnCamera) => {
    const { cameraFollow, positionSmoothing, angleSmoothing } = useSettingsStore.getState()
    const frame = engine.draw(now, dt, { base, cameraFollow, positionSmoothing, angleSmoothing,
      smoothing: settings.current.smoothing ?? 0.5, parts: trackingParts(settings.current) }, onCamera)
    driver?.apply(frame.driver)
  }, [driver, engine])
  const sequence = useRef(0)
  const epoch = useRef(0)
  useEffect(() => {
    if (enabled) epoch.current++
  }, [enabled, source])

  useEffect(() => {
    const video = videoRef.current
    if (!enabled || !driver || !video) return
    let active = true
    let paused = false
    let generation = 0
    let raf: number | undefined
    let lastSubmit = 0
    let lastResult: number | undefined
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
    return () => {
      active = false
      controller.close()
      stopLoop()
      controls.current = null
      set({ pipelineState: 'idle', pipelineStatus: null, error: null, debugData: null })
    }
  }, [enabled, source, videoRef, driver, poseTracking, handTracking])

  const start = useCallback(() => controls.current?.start(), [])
  const stop = useCallback(() => controls.current?.stop(), [])
  return {
    follower,
    capabilities: driver?.expressions.capabilities,
    updateAvatar,
    isTracking: state === 'tracking',
    isInitializing: state === 'initializing',
    isWaitingForVideo: state === 'waiting-video',
    error,
    start,
    stop,
  }
}

declare global {
  interface Window {
    animoviBlendshapes?: Record<string, number>
  }
}
