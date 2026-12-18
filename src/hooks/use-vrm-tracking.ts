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
import { FramePacer } from '../lib/perf/frame-pacing'
import { frameOutcomes, trackingProfiler } from '../lib/perf/profiler-instances'

export interface UseVRMTrackingOptions extends TrackingChannels {
  vrm: VRM | null
  videoRef: React.RefObject<HTMLVideoElement | null>
  source?: MediaStream | string | null
  captureFailed?: boolean
  enabled?: boolean
  smoothing?: number
  /** Target submissions per second. Range and default: {@link trackingRate}. */
  targetFps?: number
}

export interface UseVRMTrackingResult {
  follower: ViewpointFollower
  capabilities?: AvatarAdapter['expressions']['capabilities']
  tickTracking: (timestamp: number) => void
  updateAvatar: (now: number, dt: number, base: CameraBase, onCamera?: OnCamera) => void
  isTracking: boolean
  isInitializing: boolean
  isWaitingForVideo: boolean
  error: Error | null
  /** Resumes tracking after stop(). Does nothing before init finishes. */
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
  const tickRef = useRef<UseVRMTrackingResult['tickTracking'] | null>(null)
  const tickTracking = useCallback((timestamp: number) => tickRef.current?.(timestamp), [])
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
    let videoFrame: number | undefined
    let measuredFps: number | undefined
    let firstSeq = 0
    const set = useTrackingStore.setState
    const resetMetrics = () => {
      if (measuredFps === undefined) return
      measuredFps = undefined
      frameOutcomes.reset()
      trackingProfiler.reset()
    }
    document.addEventListener('visibilitychange', resetMetrics)
    const stopTicks = () => {
      resetMetrics()
      tickRef.current = null
      if (videoFrame !== undefined) video.cancelVideoFrameCallback(videoFrame)
      videoFrame = undefined
    }
    const startTicks = () => {
      if (tickRef.current) return
      const pacer = new FramePacer()
      let fresh = false
      const markFresh = () => {
        if (tickRef.current !== tick) return
        fresh = true
        videoFrame = video.requestVideoFrameCallback(markFresh)
      }
      const submit = (timestamp: number) => {
        if (video.paused) return false
        if ((videoFrame !== undefined && !fresh) || !isVideoReady(video)) {
          frameOutcomes.count('noImage', timestamp)
          return false
        }
        const status = controller.submit(video, timestamp, useTrackingStore.getState().debugEnabled)
        if (status === 'busy') frameOutcomes.count('busy', timestamp)
        if (status !== 'accepted') return false
        if (measuredFps !== undefined) frameOutcomes.count('requests', timestamp)
        fresh = false
        return true
      }
      const tick = (timestamp: number) => {
        const fps = settings.current.targetFps ?? trackingRate.initial
        if (video.paused) resetMetrics()
        else if (measuredFps !== fps) {
          resetMetrics()
          firstSeq = sequence.current + 1
          measuredFps = fps
        }
        pacer.admit(timestamp, fps, submit)
      }
      tickRef.current = tick
      videoFrame = video.requestVideoFrameCallback?.(markFresh)
      set({ pipelineState: 'tracking' })
    }
    function fail(error: Error) {
      active = false
      stopTicks()
      controls.current = null
      set({ pipelineState: 'error', error })
    }
    function dispose() {
      active = false
      controller.close()
      videoWait?.abort()
      stopTicks()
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
          stopTicks()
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
              startTicks()
            },
            stop() {
              paused = true
              stopTicks()
              set({ pipelineState: 'idle' })
            },
          }
          if (paused) set({ pipelineState: 'idle' })
          else startTicks()
        },
        error(reason) {
          fail(new Error(reason))
        },
        result(envelope) {
          if (!active || paused) return
          const receivedAt = performance.now()
          const { counts, raw, timings } = envelope
          if (process.env.NODE_ENV === 'development' && envelope.frame.face) {
            Object.assign(envelope.frame.face.blendshapes, window.animoviBlendshapes)
          }
          if (!driver.engine.observe(envelope.streamEpoch, envelope.seq, envelope.frame, poseTracking)) return
          if (measuredFps !== undefined && envelope.seq >= firstSeq) {
            frameOutcomes.result(envelope.seq, envelope.frame.timestamp, receivedAt)
            for (const [stage, timing] of Object.entries(timings)) {
              trackingProfiler.record(stage, timing.lastMs, receivedAt)
            }
          }
          const { debugEnabled, setDebugData } = useTrackingStore.getState()
          if (debugEnabled)
            setDebugData({
              counts,
              rawLandmarks: raw,
              blendshapes: driver.blendshapes,
              appliedRotations: { ...driver.snapshot },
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
    return () => {
      document.removeEventListener('visibilitychange', resetMetrics)
      dispose()
    }
  }, [enabled, source, videoRef, driver, poseTracking, handTracking])

  useEffect(() => {
    if (captureFailed) stopForCaptureFailure.current?.()
  }, [captureFailed])

  const start = useCallback(() => controls.current?.start(), [])
  const stop = useCallback(() => controls.current?.stop(), [])
  return {
    follower,
    capabilities: driver?.expressions.capabilities,
    tickTracking,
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
