import { useTrackingStore } from '../stores/tracking-store'
import type { WorkerInMessage, WorkerOutMessage } from '../lib/worker/protocol'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useVRMTracking } from './use-vrm-tracking'
import { solveHolistic } from '../lib/solver/holistic-solver'

vi.mock('../lib/mediapipe/landmarker-session', () => {
  class MockLandmarkerSession {
    initialize = vi.fn().mockResolvedValue(undefined)
    detect = vi
      .fn()
      .mockReturnValue({ face: [], pose: [], poseWorld: [], leftHand: [], rightHand: [] })
    dispose = vi.fn().mockResolvedValue(undefined)
  }
  return { LandmarkerSession: MockLandmarkerSession }
})

vi.mock('../lib/vrm/tracking-bridge', () => {
  class MockTrackingBridge {
    update = vi.fn()
    setOptions = vi.fn()
    setSmoothing = vi.fn()
    dispose = vi.fn()
  }
  return { TrackingBridge: MockTrackingBridge }
})

vi.mock('../lib/solver/holistic-solver', () => ({
  solveHolistic: vi.fn().mockReturnValue({
    face: {
      head: { pitch: 0, yaw: 0, roll: 0 },
      eyes: { leftBlink: 0, rightBlink: 0 },
      mouth: { open: 0, smile: 0 },
    },
    pose: {
      spine: { pitch: 0, yaw: 0, roll: 0 },
      leftArm: {
        shoulder: { x: 0, y: 0, z: 0 },
        elbow: { x: 0, y: 0, z: 0 },
      },
      rightArm: {
        shoulder: { x: 0, y: 0, z: 0 },
        elbow: { x: 0, y: 0, z: 0 },
      },
    },
    leftHand: null,
    rightHand: null,
  }),
}))

function mockWorkers() {
  const workers: FakeWorker[] = []
  class FakeWorker {
    onmessage!: (event: { data: WorkerOutMessage }) => void
    onerror!: () => void
    postMessage = vi.fn<(message: WorkerInMessage) => void>()
    terminate = vi.fn()
    constructor() {
      workers.push(this)
    }
  }
  vi.stubGlobal('Worker', FakeWorker)
  return workers
}

describe('useVRMTracking', () => {
  const mockVRM = {
    humanoid: {
      getNormalizedBoneNode: vi.fn(),
    },
    expressionManager: {
      setValue: vi.fn(),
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

  it('should return expected interface when enabled and VRM is provided', () => {
    const { result } = renderHook(() =>
      useVRMTracking({
        vrm: mockVRM as never,
        videoRef: mockVideoRef,
        source: mockStream,
        enabled: true,
      }),
    )

    expect(result.current).toHaveProperty('isTracking')
    expect(result.current).toHaveProperty('isInitializing')
    expect(result.current).toHaveProperty('error')
    expect(result.current).toHaveProperty('start')
    expect(result.current).toHaveProperty('stop')
    expect(typeof result.current.start).toBe('function')
    expect(typeof result.current.stop).toBe('function')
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
        expect(result.current.isInitializing || result.current.isTracking).toBe(true)
      },
      { timeout: 500 },
    )

    await vi.waitFor(
      () => {
        expect(result.current.isTracking).toBe(true)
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

    expect(result.current.isTracking).toBe(false)
    expect(result.current.isInitializing).toBe(false)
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

    expect(result.current.isTracking).toBe(false)
  })

  it('should not initialize when videoRef.current is null', () => {
    const nullVideoRef = { current: null }

    const { result } = renderHook(() =>
      useVRMTracking({
        vrm: mockVRM as never,
        videoRef: nullVideoRef,
        source: mockStream,
        enabled: true,
      }),
    )

    expect(result.current.isTracking).toBe(false)
    expect(result.current.isInitializing).toBe(false)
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
        expect(result.current.isTracking).toBe(true)
      },
      { timeout: 500 },
    )

    const newStream = {} as MediaStream
    rerender({ stream: newStream })

    await vi.waitFor(
      () => {
        expect(result.current.isTracking).toBe(true)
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

    expect(result.current.isTracking).toBe(false)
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
        expect(result.current.isTracking).toBe(true)
        expect(result.current.isWaitingForVideo).toBe(false)
      },
      { timeout: 500 },
    )
  })

  it('applies a new target FPS to the running loop', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})

    const { result, rerender } = renderHook(
      ({ targetFps }) =>
        useVRMTracking({
          vrm: mockVRM as never,
          videoRef: mockVideoRef,
          source: mockStream,
          enabled: true,
          targetFps,
        }),
      { initialProps: { targetFps: 30 } },
    )
    await vi.waitFor(() => {
      expect(result.current.isTracking).toBe(true)
    })

    rerender({ targetFps: 10 })
    vi.mocked(solveHolistic).mockClear()
    for (let t = 0; t <= 1000; t += 1000 / 60) {
      frames.splice(0).forEach((cb) => cb(t))
    }

    // 10 FPS over one second. The 30 FPS interval gives about 30.
    expect(vi.mocked(solveHolistic).mock.calls.length).toBeGreaterThanOrEqual(9)
    expect(vi.mocked(solveHolistic).mock.calls.length).toBeLessThanOrEqual(11)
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
    const workers: FakeWorker[] = []
    class FakeWorker {
      onmessage: ((e: { data: unknown }) => void) | null = null
      onerror: (() => void) | null = null
      postMessage = vi.fn()
      terminate = vi.fn()
      constructor() {
        workers.push(this)
      }
    }
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('Worker', FakeWorker)
    vi.stubGlobal('createImageBitmap', () => Promise.resolve({ close: vi.fn() }))
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    let now = 0
    const runFrames = async (count: number) => {
      for (let i = 0; i < count; i++) {
        now += 100
        frames.splice(0).forEach((cb) => cb(now))
        await act(async () => {})
      }
    }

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
      expect(result.current.isTracking).toBe(true)
    })
    await runFrames(1)
    expect(workers[0].postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'frame' }),
      expect.anything(),
    )

    await act(async () => {
      workers[0].onerror!()
    })
    vi.mocked(solveHolistic).mockClear()
    await runFrames(3)

    expect(solveHolistic).toHaveBeenCalled()
  })

  it('changes sessions on every restart but changes epoch only for input or re-enable', async () => {
    const workers = mockWorkers()
    let tick!: FrameRequestCallback
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      tick = cb
      return 1
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close: vi.fn() })),
    )
    let props = {
      source: mockStream as MediaStream | string,
      enabled: true,
      vrm: mockVRM,
      poseTracking: true,
    }
    const { rerender } = renderHook(
      (p: typeof props) => useVRMTracking({ ...p, vrm: p.vrm as never, videoRef: mockVideoRef }),
      { initialProps: props },
    )
    async function frame() {
      const worker = workers.at(-1)!
      await act(async () => worker.onmessage({ data: { type: 'ready' } }))
      await act(async () => tick(100))
      const message = worker.postMessage.mock.lastCall![0]
      if (message.type !== 'frame') throw new Error('expected frame')
      return message
    }
    const first = await frame()
    for (const patch of [{ vrm: { ...mockVRM } }, { poseTracking: false }]) {
      rerender((props = { ...props, ...patch }))
      const message = await frame()
      expect(message.sessionId).toBeGreaterThan(first.sessionId)
      expect(message.streamEpoch).toBe(first.streamEpoch)
    }
    let epoch = first.streamEpoch
    for (const source of [{} as MediaStream, '/first.mp4', '/second.mp4']) {
      rerender((props = { ...props, source }))
      const message = await frame()
      expect(message.streamEpoch).toBeGreaterThan(epoch)
      epoch = message.streamEpoch
    }
    rerender({ ...props, enabled: false })
    rerender(props)
    expect((await frame()).streamEpoch).toBeGreaterThan(epoch)
  })

  it('reports the rate of received results and reads the overlay flag per frame', async () => {
    const workers = mockWorkers()
    let tick!: FrameRequestCallback
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      tick = cb
      return 1
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close: vi.fn() })),
    )
    renderHook(() => useVRMTracking({ vrm: mockVRM as never, videoRef: mockVideoRef }))
    const worker = workers[0]
    await act(async () => worker.onmessage({ data: { type: 'ready' } }))
    const clock = vi.spyOn(performance, 'now')
    const blendshapes = [{ categoryName: 'eyeBlinkLeft', score: 0.38, index: 9, displayName: '' }]
    for (const [i, time] of [100, 150].entries()) {
      useTrackingStore.getState().setDebugEnabled(i === 1)
      await act(async () => tick(time))
      const request = worker.postMessage.mock.lastCall![0]
      if (request.type !== 'frame') throw new Error('expected frame')
      expect(request.includeRaw).toBe(i === 1)
      clock.mockReturnValue(time)
      worker.onmessage({
        data: {
          type: 'result',
          envelope: {
            ...request,
            ...(request.includeRaw && { blendshapes }),
            counts: { face: 0, pose: 0, leftHand: 0, rightHand: 0 },
            frame: { face: null, pose: null, leftHand: null, rightHand: null },
            timings: {},
          },
        },
      })
    }
    expect(useTrackingStore.getState().debugData?.blendshapes).toEqual(blendshapes)
    expect(useTrackingStore.getState().debugData?.performance.fps).toBe(20)
    useTrackingStore.getState().setDebugEnabled(false)
    clock.mockRestore()
  })
})
