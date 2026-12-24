import type { FrameRequest, TrackingEnvelope } from './pipeline'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { startPipeline } from './controller'
import type { WorkerInMessage, WorkerOutMessage } from '../worker/protocol'

const { initialize, detect, dispose } = vi.hoisted(() => ({
  initialize: vi.fn(),
  detect: vi.fn(),
  dispose: vi.fn(),
}))
vi.mock('../mediapipe/landmarker-session', () => ({
  LandmarkerSession: class {
    initialize = initialize
    detect = detect
    dispose = dispose
  },
}))
const empty = {
  source: { width: 640, height: 480 }, blendshapes: [],
  face: [], pose: [], poseWorld: [], leftHand: [], rightHand: [],
}
class WorkerDouble {
  postMessage = vi.fn<(msg: WorkerInMessage) => void>()
  terminate = vi.fn()
  onmessage!: (event: { data: WorkerOutMessage }) => void
  constructor() {
    workers.push(this)
  }
  send(data: WorkerOutMessage) {
    this.onmessage({ data })
  }
}
let workers: WorkerDouble[] = []
const video = {} as HTMLVideoElement
function setup() {
  vi.stubGlobal('Worker', WorkerDouble)
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close: vi.fn() })),
  )
  const status = vi.fn(),
    result = vi.fn(),
    error = vi.fn(),
    ready = vi.fn()
  const controller = startPipeline('holistic', { status, result, error, ready })
  return { ...controller, status, result, error, ready }
}
beforeEach(() => {
  initialize.mockResolvedValue(undefined)
})
afterEach(() => {
  workers = []
  vi.resetAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('tries each delegate once, then reports the final reason', async () => {
  initialize.mockRejectedValue(new Error('main init failed'))
  const run = setup()
  for (const delegate of ['GPU', 'CPU']) {
    const worker = workers.at(-1)!
    expect(worker.postMessage.mock.calls[0][0]).toMatchObject({ type: 'init', delegate })
    worker.send({ type: 'error', message: 'worker init failed' })
  }
  await vi.waitFor(() => expect(run.error).toHaveBeenCalledWith('main init failed'))
  expect(run.status.mock.calls.map(([s]) => [s.transport, s.delegate])).toEqual([
    ['worker', 'GPU'],
    ['worker', 'CPU'],
    ['main', 'GPU'],
    ['main', 'CPU'],
  ])
  run.close()
})

it('gives a worker 120 seconds for each step to its first result, then 15 seconds per frame', async () => {
  vi.useFakeTimers()
  detect.mockReturnValue(empty)
  const run = setup()
  const worker = workers[0]
  const frame = { streamEpoch: 4, timestamp: 20, includeRaw: false }
  await vi.advanceTimersByTimeAsync(119_999)
  worker.send({ type: 'ready' })
  run.submit(video, frame)
  await vi.advanceTimersByTimeAsync(119_999)
  const request = worker.postMessage.mock.lastCall![0]
  if (request.type !== 'frame') throw new Error('expected a frame')
  worker.send({ type: 'result', envelope: emptyEnvelope(request) })
  run.submit(video, frame)
  await vi.advanceTimersByTimeAsync(14_999)
  expect(worker.terminate).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(worker.terminate).toHaveBeenCalledOnce()
  expect(run.submit(video, frame)).toBe('accepted')
  expect(run.result.mock.lastCall![0].seq).toBeGreaterThan(request.seq)
  run.close()
})

it('resets the three-error threshold on an empty result and bounds retries across both transports', async () => {
  const run = setup()
  for (const workerIndex of [0, 1]) {
    const worker = workers[workerIndex]
    worker.send({ type: 'ready' })
    for (let i = 0; i < 6; i++) {
      run.submit(video, { streamEpoch: 4, timestamp: i, includeRaw: false })
      await Promise.resolve()
      const request = worker.postMessage.mock.lastCall![0]
      if (request.type !== 'frame') throw new Error('expected a frame')
      if (i === 2) worker.send({ type: 'result', envelope: emptyEnvelope(request) })
      else worker.send({ type: 'error', message: 'bad graph' })
      expect(worker.terminate.mock.calls.length).toBe(i === 5 ? 1 : 0)
    }
  }
  await vi.waitFor(() => expect(run.ready).toHaveBeenCalledTimes(3))
  detect.mockImplementation(() => {
    throw new Error('bad graph')
  })
  for (let i = 0; i < 6; i++) {
    run.submit(video, { streamEpoch: 4, timestamp: i, includeRaw: false })
    await Promise.resolve()
    await Promise.resolve()
  }
  expect(run.error).toHaveBeenCalledExactlyOnceWith('bad graph')
  expect(run.status.mock.calls.map(([s]) => s.delegate)).toEqual(['GPU', 'CPU', 'GPU', 'CPU'])
  run.close()
})

function emptyEnvelope({ streamEpoch, seq, timestamp }: FrameRequest): TrackingEnvelope {
  return {
    streamEpoch,
    seq,
    counts: { face: 0, pose: 0, leftHand: 0, rightHand: 0 },
    frame: {
      timestamp, source: empty.source, view: null, placement: null,
      face: null, body: null, leftHand: null, rightHand: null,
    },
    timings: { frame: 0, mediapipe: 0, solver: 0 },
  }
}

it('closes a late bitmap and ignores late replies without releasing the replacement session', async () => {
  const first = setup(),
    old = workers[0]
  expect(first.submit(video, { streamEpoch: 4, timestamp: 0, includeRaw: false })).toBe('inactive')
  old.send({ type: 'ready' })
  const bitmap = Promise.withResolvers<ImageBitmap>()
  vi.mocked(createImageBitmap).mockReturnValueOnce(bitmap.promise)
  expect(first.submit(video, { streamEpoch: 4, timestamp: 10, includeRaw: true })).toBe('accepted')
  expect(first.submit(video, { streamEpoch: 4, timestamp: 11, includeRaw: true })).toBe('busy')
  expect(createImageBitmap).toHaveBeenCalledOnce()
  first.close()
  expect(first.submit(video, { streamEpoch: 4, timestamp: 12, includeRaw: true })).toBe('inactive')
  const next = setup(),
    current = workers[1]
  current.send({ type: 'ready' })
  next.submit(video, { streamEpoch: 4, timestamp: 20, includeRaw: true })
  const close = vi.fn()
  bitmap.resolve({ close } as unknown as ImageBitmap)
  await Promise.resolve()
  expect(close).toHaveBeenCalledOnce()
  expect(old.postMessage).toHaveBeenCalledTimes(1)
  const request = current.postMessage.mock.lastCall![0]
  if (request.type !== 'frame') throw new Error('expected a frame')
  old.send({ type: 'result', envelope: emptyEnvelope(request) })
  expect(first.result).not.toHaveBeenCalled()
  expect(next.result).not.toHaveBeenCalled()
  expect(next.submit(video, { streamEpoch: 4, timestamp: 30, includeRaw: true })).toBe('busy')
  await Promise.resolve()
  expect(current.postMessage).toHaveBeenCalledTimes(2)
  current.send({ type: 'result', envelope: emptyEnvelope(request) })
  expect(next.result).toHaveBeenCalledOnce()
  next.close()
})

it('returns equivalent envelopes through the worker endpoint and the main-thread fallback', async () => {
  const { workerEndpoint } = await import('../worker/tracking.worker')
  const run = setup(),
    worker = workers[0]
  const handle = workerEndpoint((message) => worker.send(message))
  await handle(worker.postMessage.mock.calls[0][0])
  const pose = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 1, visibility: 0.4 }))
  pose[11].visibility = pose[12].visibility = 1
  pose[11].x = 0.7
  pose[12].x = 0.3
  const face = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }))
  face[33].x = 0.4
  face[263].x = 0.6
  face[10].y = 0.3
  const blendshapes = [{ categoryName: 'jawOpen', score: 0.42 }]
  let now = 1234
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  detect.mockImplementation(() => {
    now += 17
    return { ...empty, face, pose, poseWorld: pose, blendshapes, rightHand: pose.slice(0, 21) }
  })
  for (const includeRaw of [false, true]) {
    run.submit(video, { streamEpoch: 4, timestamp: 1234, includeRaw: includeRaw })
    await Promise.resolve()
    const request = worker.postMessage.mock.lastCall![0]
    if (request.type !== 'frame') throw new Error('expected a frame')
    await handle(request)
    expect(request.bitmap.close).toHaveBeenCalledOnce()
  }
  run.close()
  const direct = setup()
  workers.at(-1)!.send({ type: 'error', message: 'GPU failed' })
  workers.at(-1)!.send({ type: 'error', message: 'CPU failed' })
  await vi.waitFor(() => expect(direct.ready).toHaveBeenCalledOnce())
  for (const includeRaw of [false, true]) direct.submit(video, { streamEpoch: 4, timestamp: 1234, includeRaw: includeRaw })
  expect(run.result).toHaveBeenCalledTimes(2)
  for (const [i, [envelope]] of run.result.mock.calls.entries()) {
    expect(envelope).toMatchObject({
      streamEpoch: 4,
      counts: { pose: 33 },
      timings: { frame: 17, mediapipe: 17, solver: 0 },
    })
    expect(envelope.frame).toMatchObject({
      timestamp: 1234,
      source: empty.source,
      face: { blendshapes: { jawOpen: 0.42 } },
      body: { torso: [0, 0, 0, 1], leftArm: expect.any(Object) },
      placement: { anchor: { x: 0, y: 0 } },
      view: { shoulderVisibility: 1 },
      rightHand: { wrist: null, fingers: { index: { curl: 0 } } },
    })
    // 0.4 of a 4:3 image's width is 0.53 of its height.
    if (i) expect(envelope.raw.pose[11].x - envelope.raw.pose[12].x).toBeCloseTo(0.4 * 640 / 480)
    else expect(envelope.raw).toBeUndefined()
    const other = direct.result.mock.calls[i][0]
    expect(other.seq).toBeGreaterThan(envelope.seq)
    expect(other).toEqual({ ...envelope, seq: other.seq })
  }
  clock.mockRestore()
  direct.close()
})

it('closes the transferred bitmap exactly once even when detection throws', async () => {
  const { workerEndpoint } = await import('../worker/tracking.worker')
  const post = vi.fn(),
    handle = workerEndpoint(post)
  await handle({ type: 'init', delegate: 'GPU', landmarker: 'face' })
  detect.mockImplementationOnce(() => {
    throw new Error('graph execution failed')
  })
  const bitmap = { close: vi.fn() } as unknown as ImageBitmap
  await handle({
    type: 'frame',
    streamEpoch: 4,
    seq: 1,
    includeRaw: false,
    timestamp: 200,
    bitmap,
  })
  expect(post.mock.lastCall).toEqual([{ type: 'error', message: 'graph execution failed' }])
  expect(bitmap.close).toHaveBeenCalledOnce()
})

it('skips a rejected bitmap without timing out or blocking the next worker frame', async () => {
  vi.useFakeTimers()
  const run = setup()
  const worker = workers[0]
  worker.send({ type: 'ready' })
  vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error('Frame unavailable'))
  run.submit(video, { streamEpoch: 4, timestamp: 20, includeRaw: false })
  await vi.advanceTimersByTimeAsync(15000)
  expect(run.status).toHaveBeenCalledOnce()
  expect(worker.postMessage).toHaveBeenCalledTimes(1) // init only

  run.submit(video, { streamEpoch: 4, timestamp: 15020, includeRaw: false })
  await Promise.resolve()
  const frame = worker.postMessage.mock.lastCall![0]
  if (frame.type !== 'frame') throw new Error('expected the next frame')
  worker.send({ type: 'result', envelope: emptyEnvelope(frame) })
  expect(run.result).toHaveBeenCalledOnce()
  run.close()
})

it('closes the bitmap and switches to main GPU if transfer to the worker throws', async () => {
  const run = setup()
  const worker = workers[0]
  worker.send({ type: 'ready' })
  const bitmap = { close: vi.fn() } as unknown as ImageBitmap
  vi.mocked(createImageBitmap).mockResolvedValueOnce(bitmap)
  worker.postMessage.mockImplementationOnce(() => {
    throw new Error('Transfer failed')
  })
  run.submit(video, { streamEpoch: 4, timestamp: 20, includeRaw: false })
  await Promise.resolve()
  expect(bitmap.close).toHaveBeenCalledOnce()
  expect(run.status.mock.lastCall?.[0]).toMatchObject({
    transport: 'main',
    delegate: 'GPU',
    degradedReason: 'Transfer failed',
  })
  run.close()
})
