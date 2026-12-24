import { frameOutcomes } from '../lib/perf/profiler-instances'
import { Vector3, Object3D } from 'three'
import { baseCamera } from '../lib/camera/compose-camera'
import { DEFAULT_FRAMING } from '../lib/camera/framing'
import { useTrackingStore } from '../stores/tracking-store'
import type { WorkerInMessage, WorkerOutMessage } from '../lib/worker/protocol'
import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useVRMTracking } from './use-vrm-tracking'
const { initialize, detect } = vi.hoisted(() => ({
  initialize: vi.fn().mockResolvedValue(undefined),
  detect: vi.fn(() => ({
    source: { width: 640, height: 480 }, blendshapes: [], face: [], pose: [], poseWorld: [], leftHand: [], rightHand: [],
  })),
}))
vi.mock('../lib/mediapipe/landmarker-session', () => ({
  LandmarkerSession: class {
    initialize = initialize
    detect = detect
    dispose = vi.fn()
  },
}))

function mockWorkers() {
  const workers: FakeWorker[] = []
  class FakeWorker {
    onmessage!: (event: { data: WorkerOutMessage }) => void
    onerror!: () => void
    postMessage = vi.fn<(message: WorkerInMessage) => void>()
    terminate = vi.fn()
    reply() {
      const request = this.postMessage.mock.lastCall![0]
      if (request.type !== 'frame') throw new Error('expected a frame')
      this.onmessage({ data: { type: 'result', envelope: {
        ...request, counts: { face: 0, pose: 0, leftHand: 0, rightHand: 0 }, timings: { frame: 0, mediapipe: 0, solver: 0 },
        frame: {
          timestamp: request.timestamp, source: { width: 640, height: 480 },
          face: null, body: null, leftHand: null, rightHand: null, view: null, placement: null,
        },
      } } })
    }
    constructor() {
      workers.push(this)
    }
  }
  vi.stubGlobal('Worker', FakeWorker)
  return workers
}

const isTracking = () => useTrackingStore.getState().pipelineState === 'tracking'

describe('useVRMTracking', () => {
  const mockVRM = {
    meta: { metaVersion: '1' },
    humanoid: {
      getNormalizedBoneNode: vi.fn(),
    },
    expressionManager: {
      getExpression: vi.fn(),
    },
  }

  const mockVideoRef = {
    current: {
      readyState: 4,
      videoWidth: 640,
      videoHeight: 480,
    } as HTMLVideoElement,
  }

  const mockStream = {} as MediaStream

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should start tracking when all prerequisites are met (vrm, video, stream, enabled)', async () => {
    const { result } = renderHook(() =>
      useVRMTracking({
        vrm: mockVRM as never,
        videoRef: mockVideoRef,
        source: mockStream,
        enabled: true,
      }),
    )

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    await vi.waitFor(
      () => {
        expect(result.current.isInitializing || isTracking()).toBe(true)
      },
      { timeout: 500 },
    )

    await vi.waitFor(
      () => {
        expect(isTracking()).toBe(true)
      },
      { timeout: 1000 },
    )
  })

  it('should not initialize when disabled', () => {
    const { result } = renderHook(() =>
      useVRMTracking({
        vrm: mockVRM as never,
        videoRef: mockVideoRef,
        source: mockStream,
        enabled: false,
      }),
    )

    expect(isTracking()).toBe(false)
    expect(result.current.isInitializing).toBe(false)
  })

  it('does not start a new session when capture has already failed', () => {
    const workers = mockWorkers()
    renderHook(() => useVRMTracking({
      vrm: mockVRM as never,
      videoRef: mockVideoRef,
      captureFailed: true,
    }))

    expect(workers).toHaveLength(0)
  })

  it.each([false, true])('preserves an initialization failure (capture fails first: %s)', async (captureFailsFirst) => {
    const workers = mockWorkers()
    const failure = new Error('MediaPipe could not initialize')
    initialize.mockRejectedValueOnce(failure).mockRejectedValueOnce(failure)
    const { rerender, result } = renderHook(
      ({ captureFailed }) => useVRMTracking({ vrm: mockVRM as never, videoRef: mockVideoRef, captureFailed }),
      { initialProps: { captureFailed: false } },
    )
    if (captureFailsFirst) rerender({ captureFailed: true })

    await act(async () => {
      for (let i = 0; i < 2; i++) {
        workers[i].onmessage({ data: { type: 'error', message: failure.message } })
      }
    })
    if (!captureFailsFirst) rerender({ captureFailed: true })

    expect(result.current.error?.message).toBe(failure.message)
  })

  it.each([false, true])('closes the session on capture failure (capture fails before ready: %s)', async (captureFailsFirst) => {
    const workers = mockWorkers()
    const video = document.createElement('video')
    const removeListener = vi.spyOn(video, 'removeEventListener')
    const videoRef = { current: video }
    const { rerender, result } = renderHook(
      ({ captureFailed }) => useVRMTracking({ vrm: mockVRM as never, videoRef, captureFailed }),
      { initialProps: { captureFailed: false } },
    )
    if (captureFailsFirst) rerender({ captureFailed: true })
    await act(async () => workers[0].onmessage({ data: { type: 'ready' } }))
    if (!captureFailsFirst) {
      expect(result.current.isWaitingForVideo).toBe(true)
      rerender({ captureFailed: true })
      expect(removeListener).toHaveBeenCalledWith('loadeddata', expect.any(Function))
    }

    expect(workers[0].terminate).toHaveBeenCalledTimes(1)
    expect(result.current.isWaitingForVideo).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('clears a video readiness timeout when capture failure arrives later', async () => {
    vi.useFakeTimers()
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const workers = mockWorkers()
    const videoRef = { current: document.createElement('video') }
    const { rerender, result } = renderHook(
      ({ captureFailed }) => useVRMTracking({ vrm: mockVRM as never, videoRef, captureFailed }),
      { initialProps: { captureFailed: false } },
    )
    await act(async () => workers[0].onmessage({ data: { type: 'ready' } }))
    await act(async () => vi.advanceTimersByTimeAsync(30000))
    expect(result.current.error?.message).toContain('Video did not become ready')

    rerender({ captureFailed: true })

    expect(result.current.error).toBeNull()
  })

  it('should not initialize when VRM is null', () => {
    const { result } = renderHook(() =>
      useVRMTracking({
        vrm: null,
        videoRef: mockVideoRef,
        source: mockStream,
        enabled: true,
      }),
    )

    expect(isTracking()).toBe(false)
  })

  it('should re-initialize tracking when stream changes', async () => {
    let currentStream: MediaStream | null = {} as MediaStream

    const { result, rerender } = renderHook(
      ({ stream }) =>
        useVRMTracking({
          vrm: mockVRM as never,
          videoRef: mockVideoRef,
          source: stream,
          enabled: true,
        }),
      { initialProps: { stream: currentStream } },
    )

    await vi.waitFor(
      () => {
        expect(isTracking()).toBe(true)
      },
      { timeout: 500 },
    )

    const newStream = {} as MediaStream
    rerender({ stream: newStream })

    await vi.waitFor(
      () => {
        expect(isTracking()).toBe(true)
      },
      { timeout: 500 },
    )
  })

  it('should indicate waiting for video state when video is not ready', async () => {
    const unreadyVideoRef = {
      current: {
        readyState: 0,
        videoWidth: 0,
        videoHeight: 0,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      } as unknown as HTMLVideoElement,
    }

    const { result } = renderHook(() =>
      useVRMTracking({
        vrm: mockVRM as never,
        videoRef: unreadyVideoRef,
        source: mockStream,
        enabled: true,
      }),
    )

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    await vi.waitFor(
      () => {
        expect(result.current.isWaitingForVideo).toBe(true)
      },
      { timeout: 500 },
    )

    expect(isTracking()).toBe(false)
  })

  it('should transition from waiting to tracking when video becomes ready', async () => {
    let readyState = 0
    let videoWidth = 0
    const listeners: Record<string, EventListener[]> = {
      loadeddata: [],
      canplay: [],
    }

    const videoRef = {
      current: {
        get readyState() {
          return readyState
        },
        get videoWidth() {
          return videoWidth
        },
        videoHeight: 0,
        addEventListener: (event: string, listener: EventListener) => {
          if (!listeners[event]) listeners[event] = []
          listeners[event].push(listener)
        },
        removeEventListener: (event: string, listener: EventListener) => {
          if (listeners[event]) {
            listeners[event] = listeners[event].filter((l) => l !== listener)
          }
        },
      } as unknown as HTMLVideoElement,
    }

    const { result } = renderHook(() =>
      useVRMTracking({
        vrm: mockVRM as never,
        videoRef,
        source: mockStream,
        enabled: true,
      }),
    )

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    await vi.waitFor(
      () => {
        expect(result.current.isWaitingForVideo).toBe(true)
      },
      { timeout: 500 },
    )

    readyState = 4
    videoWidth = 640

    await act(async () => {
      listeners.loadeddata?.forEach((listener) => listener(new Event('loadeddata')))
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    await vi.waitFor(
      () => {
        expect(isTracking()).toBe(true)
        expect(result.current.isWaitingForVideo).toBe(false)
      },
      { timeout: 500 },
    )
  })

  function videoFrames() {
    const callbacks: VideoFrameRequestCallback[] = []
    const video = {
      ...mockVideoRef.current,
      paused: false,
      currentTime: 0,
      requestVideoFrameCallback: (cb: VideoFrameRequestCallback) => callbacks.push(cb),
      cancelVideoFrameCallback: vi.fn(),
    }
    return {
      current: video,
      callbacks,
      present(time: number) {
        video.currentTime = time
        callbacks.at(-1)!(0, { mediaTime: time } as VideoFrameCallbackMetadata)
      },
    }
  }

  it('times replies at receipt and excludes requests from the previous tracking rate', async () => {
    const workers = mockWorkers()
    vi.stubGlobal('createImageBitmap', async () => ({ close: vi.fn() }))
    const { result, rerender } = renderHook((targetFps: number) => useVRMTracking({
      vrm: mockVRM as never, videoRef: mockVideoRef, targetFps,
    }), { initialProps: 10 })
    const tick = result.current.tickTracking
    const worker = workers[0]
    await act(async () => worker.onmessage({ data: { type: 'ready' } }))
    tick(100)
    await Promise.resolve()
    tick(200)
    const clock = vi.spyOn(performance, 'now').mockReturnValue(254)
    onTestFinished(() => clock.mockRestore())
    worker.reply()
    tick(270)
    expect(frameOutcomes.read(290)).toMatchObject({ requests: 2, busy: 1, results: 1, reply: { last: 154 } })
    rerender(20)
    tick(280)
    expect(frameOutcomes.read(300)).toMatchObject({ results: 0, reply: undefined })
    await Promise.resolve()
    clock.mockReturnValue(350)
    worker.reply()
    expect(frameOutcomes.read(360).results).toBe(0)
    tick(360)
    await Promise.resolve()
    clock.mockReturnValue(390)
    worker.reply()
    expect(frameOutcomes.read(420)).toMatchObject({ results: 1, reply: { last: 30 } })
  })

  it('takes the newest video on the first free tick after a busy deadline, even across a loop', async () => {
    const workers = mockWorkers()
    const videoRef = videoFrames()
    const samples: number[] = []
    vi.stubGlobal('createImageBitmap', async (video: HTMLVideoElement) => {
      samples.push(video.currentTime)
      return { close: vi.fn() }
    })
    const { result } = renderHook(() => useVRMTracking({ vrm: mockVRM as never, videoRef, targetFps: 10 }))
    const worker = workers[0]
    await act(async () => worker.onmessage({ data: { type: 'ready' } }))
    const tick = result.current.tickTracking
    videoRef.present(5.8)
    tick(0)
    await Promise.resolve()
    videoRef.present(5.9)
    tick(100)
    videoRef.present(0.01)
    tick(150)
    expect(samples).toEqual([5.8])
    worker.reply()
    tick(154)
    await Promise.resolve()
    expect(samples).toEqual([5.8, 0.01])
    expect(worker.postMessage.mock.lastCall![0]).toMatchObject({ timestamp: 154 })
    worker.onmessage({ data: { type: 'error', message: 'bad frame' } })
    videoRef.present(0.05)
    tick(200)
    tick(253)
    expect(samples).toHaveLength(2)
    tick(254)
    expect(samples).toEqual([5.8, 0.01, 0.05])
  })

  it('does not reuse a frame on pause, source replacement, or teardown', async () => {
    const workers = mockWorkers()
    const videoRef = videoFrames()
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('frame unavailable')))
    const { result, rerender, unmount } = renderHook((source: string) => useVRMTracking({
      vrm: mockVRM as never, videoRef, source,
    }), { initialProps: '/first.webm' })
    await act(async () => workers[0].onmessage({ data: { type: 'ready' } }))
    const tick = result.current.tickTracking
    videoRef.present(0)
    tick(100)
    await Promise.resolve()
    tick(200)
    videoRef.current.paused = true
    videoRef.present(0.1)
    tick(300)
    expect(createImageBitmap).toHaveBeenCalledOnce()
    videoRef.current.paused = false
    videoRef.present(0.2)
    tick(400)
    await Promise.resolve()
    expect(createImageBitmap).toHaveBeenCalledTimes(2)
    const old = videoRef.callbacks.at(-1)!
    const staleId = videoRef.callbacks.length
    rerender('/second.webm')
    expect(videoRef.current.cancelVideoFrameCallback).toHaveBeenCalledExactlyOnceWith(staleId)
    old(0, {} as VideoFrameCallbackMetadata)
    expect(result.current.tickTracking).toBe(tick)
    tick(500)
    expect(createImageBitmap).toHaveBeenCalledTimes(2)
    videoRef.present(0)
    tick(510)
    await Promise.resolve()
    expect(createImageBitmap).toHaveBeenCalledTimes(3)
    videoRef.present(0.05)
    unmount()
    expect(videoRef.current.cancelVideoFrameCallback).toHaveBeenCalledTimes(2)
    tick(900)
    expect(createImageBitmap).toHaveBeenCalledTimes(3)
  })

  it('applies a new target FPS to the running session without a video callback API', async () => {
    const { result, rerender } = renderHook(
      ({ targetFps }) =>
        useVRMTracking({
          vrm: mockVRM as never,
          videoRef: mockVideoRef,
          source: mockStream,
          enabled: true,
          targetFps,
        }),
      { initialProps: { targetFps: undefined as number | undefined } },
    )
    await act(async () => {})
    expect(isTracking()).toBe(true)

    vi.mocked(detect).mockClear()
    for (let t = 10; t <= 1000; t += 10) result.current.tickTracking(t)
    expect(detect).toHaveBeenCalledTimes(10)
    rerender({ targetFps: 20 })
    vi.mocked(detect).mockClear()
    for (let t = 1010; t <= 2000; t += 10) result.current.tickTracking(t)
    expect(detect).toHaveBeenCalledTimes(20)
  })

  it('terminates a worker that becomes ready after unmount', async () => {
    const workers = mockWorkers()

    const { unmount } = renderHook(() =>
      useVRMTracking({
        vrm: mockVRM as never,
        videoRef: mockVideoRef,
        source: mockStream,
        enabled: true,
      }),
    )
    await vi.waitFor(() => {
      expect(workers).toHaveLength(1)
    })

    unmount()
    await act(async () => {
      workers[0].onmessage!({ data: { type: 'ready' } })
    })

    expect(workers[0].terminate).toHaveBeenCalled()
  })

  it('falls back to main-thread tracking when the worker fails after init', async () => {
    const workers = mockWorkers()
    vi.stubGlobal('createImageBitmap', () => Promise.resolve({ close: vi.fn() }))
    const { result } = renderHook(() =>
      useVRMTracking({
        vrm: mockVRM as never,
        videoRef: mockVideoRef,
        source: mockStream,
        enabled: true,
      }),
    )
    await vi.waitFor(() => {
      expect(workers).toHaveLength(1)
    })
    await act(async () => {
      workers[0].onmessage!({ data: { type: 'ready' } })
    })
    await vi.waitFor(() => {
      expect(isTracking()).toBe(true)
    })
    await act(async () => result.current.tickTracking(100))
    expect(workers[0].postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'frame' }),
      expect.anything(),
    )

    await act(async () => {
      workers[0].onerror!()
    })
    vi.mocked(detect).mockClear()
    for (const t of [200, 210, 300, 310, 400]) result.current.tickTracking(t)
    expect(detect).toHaveBeenCalledTimes(3)
  })

  it('restarts the detector only for another model, and raises the epoch only for input or re-enable', async () => {
    const workers = mockWorkers()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close: vi.fn() })),
    )
    let props = {
      source: mockStream as MediaStream | string,
      enabled: true,
      vrm: mockVRM,
      poseTracking: true,
      handTracking: false,
    }
    const { result, rerender } = renderHook(
      (p: typeof props) => useVRMTracking({ ...p, vrm: p.vrm as never, videoRef: mockVideoRef }),
      { initialProps: props },
    )
    let time = 0
    async function frame(expectedWorkers: number) {
      expect(workers).toHaveLength(expectedWorkers)
      const worker = workers.at(-1)!
      if (worker.postMessage.mock.calls.length === 1) {
        await act(async () => worker.onmessage({ data: { type: 'ready' } }))
      }
      await act(async () => result.current.tickTracking((time += 100)))
      const message = worker.postMessage.mock.lastCall![0]
      if (message.type !== 'frame') throw new Error('expected frame')
      expect(message.timestamp).toBe(time)
      worker.reply()
      return message
    }
    let last = await frame(1)
    const follower = result.current.follower
    const calibrate = () => {
      for (let i = 0; i < 15; i++) follower.observe(last.streamEpoch, { anchor: { x: 0, y: 0 }, scale: 1 })
    }
    calibrate()
    for (const [patch, workerCount] of [
      [{ vrm: { ...mockVRM } }, 1],
      [{ handTracking: true }, 1],
      [{ poseTracking: false }, 1],
      [{ handTracking: false }, 2],
    ] as const) {
      rerender((props = { ...props, ...patch }))
      const message = await frame(workerCount)
      expect(message.streamEpoch).toBe(last.streamEpoch)
      expect(message.seq).toBeGreaterThan(last.seq)
      expect(result.current.follower.ready).toBe(true)
      last = message
    }
    for (const source of [{} as MediaStream, '/first.mp4', '/second.mp4']) {
      rerender((props = { ...props, source }))
      const message = await frame(2)
      expect(message.streamEpoch).toBeGreaterThan(last.streamEpoch)
      last = message
    }
    rerender({ ...props, enabled: false })
    rerender(props)
    expect((await frame(3)).streamEpoch).toBeGreaterThan(last.streamEpoch)
  })

  it('starts the detector while the avatar loads, and tracks once it is there', async () => {
    const workers = mockWorkers()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close: vi.fn() })))
    const { result, rerender } = renderHook(
      (props: { vrm: typeof mockVRM | null; vrmLoading: boolean }) =>
        useVRMTracking({ vrm: props.vrm as never, vrmLoading: props.vrmLoading, videoRef: mockVideoRef }),
      { initialProps: { vrm: null, vrmLoading: false } as { vrm: typeof mockVRM | null; vrmLoading: boolean } },
    )
    expect(workers).toHaveLength(0)
    rerender({ vrm: null, vrmLoading: true })
    await act(async () => workers[0].onmessage({ data: { type: 'ready' } }))
    result.current.tickTracking(100)
    expect(createImageBitmap).not.toHaveBeenCalled()
    rerender({ vrm: mockVRM, vrmLoading: false })
    expect(isTracking()).toBe(true)
    result.current.tickTracking(200)
    expect(createImageBitmap).toHaveBeenCalledOnce()
    expect(workers).toHaveLength(1)
  })

  it('stops the detector when the avatar fails to load', () => {
    const workers = mockWorkers()
    const { rerender, result } = renderHook(
      (vrmLoading: boolean) => useVRMTracking({ vrm: null, vrmLoading, videoRef: mockVideoRef }),
      { initialProps: true },
    )
    rerender(false)
    expect(workers[0].terminate).toHaveBeenCalledOnce()
    expect(result.current.isInitializing).toBe(false)
  })

  it('drops the last image of the previous camera', async () => {
    const workers = mockWorkers()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close: vi.fn() })))
    const { result, rerender } = renderHook(
      (source: string) => useVRMTracking({ vrm: mockVRM as never, videoRef: mockVideoRef, source }),
      { initialProps: '/first.webm' },
    )
    await act(async () => workers[0].onmessage({ data: { type: 'ready' } }))
    await act(async () => result.current.tickTracking(100))
    const observe = vi.spyOn(result.current.follower, 'observe')
    rerender('/second.webm')
    workers[0].reply()
    expect(observe).not.toHaveBeenCalled()
    await act(async () => result.current.tickTracking(200))
    workers[0].reply()
    expect(observe).toHaveBeenCalledOnce()
  })

  async function faceSession(options: { faceTracking?: boolean; smoothing?: number } = {}) {
    const workers = mockWorkers()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close: vi.fn() })))
    const head = new Object3D()
    const vrm = { ...mockVRM, humanoid: { getNormalizedBoneNode: (name: string) => name === 'head' ? head : null } }
    const { result } = renderHook(() => useVRMTracking({ ...options, vrm: vrm as never, videoRef: mockVideoRef }))
    const worker = workers[0]
    await act(async () => worker.onmessage({ data: { type: 'ready' } }))
    const clock = vi.spyOn(performance, 'now')
    onTestFinished(() => clock.mockRestore())
    async function publish(time: number) {
      await act(async () => result.current.tickTracking(time))
      const request = worker.postMessage.mock.lastCall![0]
      if (request.type !== 'frame') throw new Error('expected frame')
      clock.mockReturnValue(time)
      worker.onmessage({ data: {
        type: 'result',
        envelope: {
          ...request,
          counts: { face: 478, pose: 0, leftHand: 0, rightHand: 0 },
          frame: {
            timestamp: time, source: { width: 640, height: 480 },
            face: { rotation: [0, Math.sin(0.3), 0, Math.cos(0.3)], gaze: { x: 0, y: 0 }, blendshapes: { jawOpen: 0.5 } },
            placement: null, view: null, body: null, leftHand: null, rightHand: null,
          },
          timings: { frame: 0, mediapipe: 0, solver: 0 },
        },
      } })
      result.current.updateAvatar(time, 1 / 30, baseCamera(DEFAULT_FRAMING, { anchor: new Vector3(), unit: 1 }, 1))
      return request
    }
    return { head, publish }
  }

  it.each([[false, 0, 0], [true, undefined, 0.18], [true, 0.2, 0.48], [true, 0.8, 0.12]] as const)(
    'drives a detected head with faceTracking=%s and smoothing=%s', async (faceTracking, smoothing, yaw) => {
      const { head, publish } = await faceSession({ faceTracking, smoothing })
      await publish(100)
      expect(head.rotation.y).toBeCloseTo(yaw)
    },
  )

  it.each([false, true])('overrides detected scores only in development (development=%s)', async development => {
    if (development) vi.stubEnv('NODE_ENV', 'development')
    window.animoviBlendshapes = { jawOpen: 1 }
    onTestFinished(() => {
      delete window.animoviBlendshapes
      vi.unstubAllEnvs()
      useTrackingStore.getState().setDebugEnabled(false)
    })
    const { publish } = await faceSession()
    expect((await publish(100)).includeRaw).toBe(false)
    useTrackingStore.getState().setDebugEnabled(true)
    expect((await publish(200)).includeRaw).toBe(true)
    const debug = useTrackingStore.getState().debugData
    expect(debug?.blendshapes?.jawOpen).toBeCloseTo(development ? 0.9 : 0.45)
  })
})
