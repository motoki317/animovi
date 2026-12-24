import { useEffect, useRef, useCallback, useMemo, useState } from 'react'
import type { VRM } from '@pixiv/three-vrm'
import { smoothingControl, trackingRate } from '../lib/tracking-controls'
import { startPipeline } from '../lib/tracking/controller'
import type { TrackingEnvelope } from '../lib/tracking/pipeline'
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
  /** An avatar is on its way, so the detector can start meanwhile. */
  vrmLoading?: boolean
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
  isInitializing: boolean
  isWaitingForVideo: boolean
  error: Error | null
}

const set = useTrackingStore.setState

export function useVRMTracking(options: UseVRMTrackingOptions): UseVRMTrackingResult {
  const {
    vrm,
    vrmLoading = false,
    videoRef,
    source,
    captureFailed = false,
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
  const resultRef = useRef<((envelope: TrackingEnvelope) => void) | null>(null)
  const follower = useMemo(() => new ViewpointFollower(), [])
  const driver = useMemo(() => vrm ? new AvatarAdapter(vrm, follower) : null, [vrm, follower])
  const engine = useMemo(() => driver?.engine ?? new Engine([], { presets: [], customs: [], lookAt: 'none' }, null, follower), [driver, follower])
  const updateAvatar = useCallback((now: number, dt: number, base: CameraBase, onCamera?: OnCamera) => {
    const { cameraFollow, positionSmoothing, angleSmoothing } = useSettingsStore.getState()
    const frame = engine.draw(now, dt, { base, cameraFollow, positionSmoothing, angleSmoothing,
      smoothing: settings.current.smoothing ?? smoothingControl.initial, parts: trackingParts(settings.current) }, onCamera)
    driver?.apply(frame.driver)
  }, [driver, engine])
  const epoch = useRef(0)
  useEffect(() => {
    if (enabled) epoch.current++
  }, [enabled, source])

  // The detector takes seconds to start, so it outlives a change of avatar, camera, or Hand Tracking.
  const landmarker = poseTracking || handTracking ? 'holistic' : 'face'
  const wanted = enabled && (vrm !== null || vrmLoading)
  const [detector, setDetector] = useState<ReturnType<typeof startPipeline> | null>(null)
  useEffect(() => {
    if (!wanted || settings.current.captureFailed) return
    const pipeline = startPipeline(landmarker, {
      status(pipelineStatus) {
        setDetector(null)
        set({ pipelineState: 'initializing', pipelineStatus, error: null, debugData: null })
      },
      // A copy, because the next attempt after a failure must restart the capture effect.
      ready: () => setDetector({ ...pipeline }),
      error(reason) {
        setDetector(null)
        set({ pipelineState: 'error', error: new Error(reason) })
      },
      result: (envelope) => resultRef.current?.(envelope),
    })
    return () => {
      pipeline.close()
      setDetector(null)
      set({ pipelineState: 'idle', pipelineStatus: null, error: null, debugData: null })
    }
  }, [wanted, landmarker])

  useEffect(() => {
    const video = videoRef.current
    if (!detector || !video) return
    if (captureFailed) {
      detector.close()
      set({ pipelineState: 'idle', pipelineStatus: null, error: null, debugData: null })
      return
    }
    if (!driver) return
    const ended = new AbortController()
    let videoFrame: number | undefined
    let measuredFps: number | undefined
    let firstTimestamp = 0
    const resetMetrics = () => {
      if (measuredFps === undefined) return
      measuredFps = undefined
      frameOutcomes.reset()
      trackingProfiler.reset()
    }
    const startTicks = () => {
      const pacer = new FramePacer()
      let fresh = false
      const markFresh = () => {
        if (ended.signal.aborted) return
        fresh = true
        videoFrame = video.requestVideoFrameCallback(markFresh)
      }
      const submit = (timestamp: number) => {
        if (video.paused) return false
        if ((videoFrame !== undefined && !fresh) || !isVideoReady(video)) {
          frameOutcomes.count('noImage', timestamp)
          return false
        }
        const includeRaw = useTrackingStore.getState().debugEnabled
        const status = detector.submit(video, { streamEpoch: epoch.current, timestamp, includeRaw })
        if (status === 'busy') frameOutcomes.count('busy', timestamp)
        if (status !== 'accepted') return false
        frameOutcomes.count('requests', timestamp)
        fresh = false
        return true
      }
      tickRef.current = (timestamp) => {
        const fps = settings.current.targetFps ?? trackingRate.initial
        if (video.paused) resetMetrics()
        else if (measuredFps !== fps) {
          resetMetrics()
          firstTimestamp = timestamp
          measuredFps = fps
        }
        pacer.admit(timestamp, fps, submit)
      }
      videoFrame = video.requestVideoFrameCallback?.(markFresh)
      set({ pipelineState: 'tracking', error: null })
    }
    resultRef.current = ({ streamEpoch, seq, frame, counts, raw, timings }) => {
      // The previous camera's last image can arrive after the switch.
      if (streamEpoch !== epoch.current) return
      const receivedAt = performance.now()
      if (process.env.NODE_ENV === 'development' && frame.face) {
        Object.assign(frame.face.blendshapes, window.animoviBlendshapes)
      }
      const { poseTracking = true } = settings.current
      if (!driver.engine.observe(streamEpoch, seq, frame, poseTracking)) return
      if (measuredFps !== undefined && frame.timestamp >= firstTimestamp) {
        frameOutcomes.result(seq, frame.timestamp, receivedAt)
        for (const [stage, ms] of Object.entries(timings)) trackingProfiler.record(stage, ms, receivedAt)
      }
      const { debugEnabled, setDebugData } = useTrackingStore.getState()
      if (debugEnabled)
        setDebugData({
          counts,
          rawLandmarks: raw,
          blendshapes: driver.blendshapes,
          appliedRotations: { ...driver.snapshot },
        })
    }
    document.addEventListener('visibilitychange', resetMetrics)
    if (isVideoReady(video)) startTicks()
    else {
      set({ pipelineState: 'waiting-video', error: null })
      waitForVideoReady(video, { timeout: 30000, signal: ended.signal }).then(startTicks, (reason) => {
        if (!ended.signal.aborted) set({ pipelineState: 'error', error: new Error(String(reason)) })
      })
    }
    return () => {
      ended.abort()
      document.removeEventListener('visibilitychange', resetMetrics)
      resetMetrics()
      tickRef.current = null
      resultRef.current = null
      if (videoFrame !== undefined) video.cancelVideoFrameCallback(videoFrame)
      set({ debugData: null })
    }
  }, [detector, driver, source, videoRef, captureFailed])

  return {
    follower,
    capabilities: driver?.expressions.capabilities,
    tickTracking,
    updateAvatar,
    isInitializing: state === 'initializing',
    isWaitingForVideo: state === 'waiting-video',
    error,
  }
}

declare global {
  interface Window {
    animoviBlendshapes?: Record<string, number>
  }
}
