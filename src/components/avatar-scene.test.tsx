import { frameOutcomes, gpuProfiler, renderProfiler } from '../lib/perf/profiler-instances'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputShader } from 'three/addons/shaders/OutputShader.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { useSettingsStore } from '../stores/settings-store'
import { AmbientLight, DirectionalLight, Object3D, BoxGeometry, Mesh, Vector2, Vector3 } from 'three'
import { describe, it, expect, vi, beforeEach, onTestFinished } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { StrictMode, createRef } from 'react'
import { CameraRig } from '../lib/camera/camera-rig'
import { AvatarScene, type AvatarSceneHandle } from './avatar-scene'

const rendererInstances: {
  setSize: ReturnType<typeof vi.fn>
  setPixelRatio: ReturnType<typeof vi.fn>
  getPixelRatio: () => number
  shadowMap: { enabled: boolean }
  render: ReturnType<typeof vi.fn>
  setClearColor: ReturnType<typeof vi.fn>
  dispose: ReturnType<typeof vi.fn>
  forceContextLoss: ReturnType<typeof vi.fn>
  domElement: HTMLCanvasElement & { toBlob: ReturnType<typeof vi.fn> }
}[] = []
const sceneInstances: {
  background: unknown
  add: ReturnType<typeof vi.fn>
  remove: ReturnType<typeof vi.fn>
}[] = []
const timerInstances: { update: ReturnType<typeof vi.fn>; getDelta: ReturnType<typeof vi.fn> }[] = []
const fakeGl = vi.hoisted(() => ({
  SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
  ALREADY_SIGNALED: 0x911a,
  TIMEOUT_EXPIRED: 0x911b,
  CONDITION_SATISFIED: 0x911c,
  WAIT_FAILED: 0x911d,
  fenceSync: vi.fn((): WebGLSync | null => ({})),
  clientWaitSync: vi.fn(),
  deleteSync: vi.fn(),
  isContextLost: () => false,
  beginQuery: vi.fn(),
  endQuery: vi.fn(),
  createQuery: () => ({}),
  deleteQuery: () => {},
  getExtension: vi.fn((name: string) => name === 'EXT_disjoint_timer_query_webgl2' ? { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 } : null),
  getParameter: () => false,
  getQueryParameter: () => false,
}))

vi.mock('three', async (importOriginal) => {
  class MockScene {
    background = null
    add = vi.fn()
    remove = vi.fn()

    constructor() {
      sceneInstances.push(this)
    }
  }
  class MockWebGLRenderer {
    domElement = Object.assign(document.createElement('canvas'), {
      toBlob: vi.fn((callback: BlobCallback) => callback(new Blob(['jpeg'], { type: 'image/jpeg' }))),
    })
    info = { reset: vi.fn(), autoReset: true }
    outputColorSpace = 'srgb'
    getRenderTarget = () => null
    setRenderTarget = vi.fn()
    getClearAlpha = () => 0
    setClearAlpha = vi.fn()
    getClearColor = vi.fn()
    clear = vi.fn()
    getPixelRatio = () => 2
    getSize = (size: Vector2) => size.set(400, 300)
    shadowMap = { enabled: false }
    setSize = vi.fn()
    setPixelRatio = vi.fn()
    setClearColor = vi.fn()
    render = vi.fn()
    dispose = vi.fn()
    forceContextLoss = vi.fn()
    getContext = () => fakeGl

    constructor() {
      rendererInstances.push(this)
    }
  }
  class MockColor {}
  class MockTimer {
    update = vi.fn().mockReturnThis()
    getDelta = vi.fn().mockReturnValue(0.016)

    constructor() {
      timerInstances.push(this)
    }
  }

  return {
    ...await importOriginal<typeof import('three')>(),
    Scene: MockScene,
    WebGLRenderer: MockWebGLRenderer,
    Color: MockColor,
    Timer: MockTimer,
  }
})

function animationFrames() {
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  onTestFinished(() => { vi.unstubAllGlobals() })
  return (at: number) => act(() => frames.shift()!(at))
}

describe('AvatarScene', () => {
  beforeEach(() => {
    rendererInstances.length = 0
    vi.clearAllMocks()
    fakeGl.clientWaitSync.mockReturnValue(fakeGl.ALREADY_SIGNALED)
  })

  it('updates the mounted lights without replacing the scene or detaching the avatar', () => {
    const vrm = { scene: new Object3D(), humanoid: { normalizedRestPose: {} }, update: vi.fn() }
    render(<AvatarScene vrm={vrm as never} />)
    const scene = sceneInstances.at(-1)!
    const objects = scene.add.mock.calls.flat()
    const light = objects.find(o => o instanceof DirectionalLight)!
    const ambient = objects.find(o => o instanceof AmbientLight)!
    expect(light.intensity).toBe(Math.PI)
    expect(ambient.intensity).toBe(0)
    scene.add.mockClear()
    act(() => useSettingsStore.setState({ light: 0.2, ambient: 1 }))
    onTestFinished(() => { useSettingsStore.setState(useSettingsStore.getInitialState()) })
    expect(light.intensity).toBeCloseTo(Math.PI / 5)
    expect(ambient.intensity).toBe(Math.PI)
    expect(sceneInstances.at(-1)).toBe(scene)
    expect(scene.add).not.toHaveBeenCalled()
    expect(scene.remove).not.toHaveBeenCalled()
  })

  it('keeps the sun direction in world space around each loaded avatar', () => {
    const avatar = (x: number) => {
      const scene = new Mesh(new BoxGeometry(2, 4, 2))
      scene.position.set(x, 2, 1)
      return { scene, humanoid: { normalizedRestPose: {} }, update: vi.fn() }
    }
    const { rerender } = render(<AvatarScene vrm={avatar(3) as never} />)
    const objects = sceneInstances.at(-1)!.add.mock.calls.flat()
    const sun = objects.find(o => o instanceof DirectionalLight)!
    expect(objects).toContain(sun.target)
    const direction = () => sun.position.clone().sub(sun.target.position).normalize()
    expect(sun.target.position).toEqual(new Vector3(3, 2, 1))
    expect(direction().x).toBeLessThan(0)
    expect(direction().y).toBeGreaterThan(0)
    expect(direction().z).toBeGreaterThan(0)
    onTestFinished(() => { useSettingsStore.setState(useSettingsStore.getInitialState()) })
    act(() => useSettingsStore.setState({ sunYaw: 90, sunPitch: -30 }))
    expect(direction().x).toBeCloseTo(Math.sqrt(3) / 2)
    expect(direction().y).toBeCloseTo(-0.5)
    expect(direction().z).toBeCloseTo(0)
    const beforeSwap = direction()
    rerender(<AvatarScene vrm={avatar(-4) as never} />)
    expect(sun.target.position).toEqual(new Vector3(-4, 2, 1))
    expect(direction().distanceTo(beforeSwap)).toBeLessThan(1e-10)
    expect(rendererInstances).toHaveLength(1)
  })

  it.each([1, 0.01])('fits shadows to a nested avatar at scale %s and toggles without a reload', (scale) => {
    const mesh = new Mesh(new BoxGeometry(2, 2, 2))
    const scene = new Object3D().add(new Object3D().add(mesh))
    mesh.scale.setScalar(scale)
    scene.position.set(5, 2, -3)
    render(<AvatarScene vrm={{ scene, humanoid: { normalizedRestPose: {} }, update: vi.fn() } as never} />)
    const sun = sceneInstances.at(-1)!.add.mock.calls.flat().find(o => o instanceof DirectionalLight)!
    expect(rendererInstances[0].shadowMap.enabled).toBe(true)
    expect(mesh.castShadow && mesh.receiveShadow).toBe(true)
    expect(sun.castShadow).toBe(true)
    expect(sun.shadow.intensity).toBe(0.5)
    onTestFinished(() => { useSettingsStore.setState(useSettingsStore.getInitialState()) })
    act(() => useSettingsStore.setState({ shadows: 0 }))
    expect(sun.castShadow).toBe(false)
    for (const sunPitch of [90, -30]) {
      act(() => useSettingsStore.setState({ shadows: 1, sunPitch }))
      expect(sun.castShadow).toBe(true)
      expect(sun.shadow.intensity).toBe(1)
      sun.updateMatrixWorld()
      sun.target.updateMatrixWorld()
      sun.shadow.updateMatrices(sun)
      expect(sun.shadow.camera.matrixWorld.determinant()).toBeCloseTo(1)
      let span = 0
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
        const clip = new Vector3(x, y, z).multiplyScalar(scale).add(scene.position).project(sun.shadow.camera)
        span = Math.max(span, Math.abs(clip.x), Math.abs(clip.y))
        expect(Math.max(...clip.toArray().map(Math.abs))).toBeLessThan(1)
      }
      expect(span).toBeGreaterThan(0.5)
    }
  })

  it('should not recreate renderer when background color changes', () => {
    rendererInstances.length = 0

    const { rerender, unmount } = render(
      <AvatarScene backgroundType="solid" backgroundColor="#000000" />
    )

    expect(rendererInstances).toHaveLength(1)
    const renderer = rendererInstances[0]

    rerender(<AvatarScene backgroundType="solid" backgroundColor="#ff0000" />)
    rerender(<AvatarScene backgroundType="solid" backgroundColor="#00ff00" />)

    expect(rendererInstances).toHaveLength(1)

    expect(renderer.dispose).not.toHaveBeenCalled()

    unmount()

    expect(renderer.dispose).toHaveBeenCalledTimes(1)
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1)
  })

  it('draws every avatar mesh, wherever its rest pose is', () => {
    const accessory = new Mesh()
    const vrm = { scene: new Object3D().add(accessory), humanoid: { normalizedRestPose: {} }, update: vi.fn() }
    render(<AvatarScene vrm={vrm as never} />)
    expect(accessory.frustumCulled).toBe(false)
  })

  it('should rotate VRM 0.x to face camera, leave VRM 1.x as-is', () => {
    const makeMockVRM = (metaVersion: '0' | '1') => ({
      meta: { metaVersion },
      scene: new Object3D(),
      humanoid: { normalizedRestPose: { } },
      update: vi.fn(),
    })

    const v0 = makeMockVRM('0')
    render(<AvatarScene vrm={v0 as never} />)
    expect(v0.scene.rotation.y).toBe(Math.PI)

    const v1 = makeMockVRM('1')
    render(<AvatarScene vrm={v1 as never} />)
    expect(v1.scene.rotation.y).toBe(0)
  })

  it('should show context lost overlay when WebGL context is lost', () => {
    render(<AvatarScene />)

    expect(screen.queryByTestId('context-lost-overlay')).not.toBeInTheDocument()

    const container = screen.getByTestId('avatar-scene')
    const canvas = container.querySelector('canvas')
    expect(canvas).toBeTruthy()

    act(() => {
      const event = new Event('webglcontextlost')
      canvas!.dispatchEvent(event)
    })

    expect(screen.getByTestId('context-lost-overlay')).toBeInTheDocument()
    expect(screen.getByText('WebGL context lost')).toBeInTheDocument()

    act(() => {
      const event = new Event('webglcontextrestored')
      canvas!.dispatchEvent(event)
    })

    expect(screen.queryByTestId('context-lost-overlay')).not.toBeInTheDocument()
  })

  it('leaves only the live canvas in the container after a StrictMode remount', () => {
    render(
      <StrictMode>
        <AvatarScene />
      </StrictMode>
    )

    const canvases = screen.getByTestId('avatar-scene').querySelectorAll('canvas')
    expect(canvases).toHaveLength(1)
    const owner = rendererInstances.find((r) => r.domElement === canvases[0])
    expect(owner?.dispose).not.toHaveBeenCalled()
  })

  it('times drawing on the GPU only while asked to', () => {
    const frame = animationFrames()
    const { rerender } = render(<AvatarScene />)
    frame(100)
    expect(fakeGl.beginQuery).not.toHaveBeenCalled()

    rerender(<AvatarScene measureGpu />)
    frame(200)
    expect(fakeGl.beginQuery).toHaveBeenCalledOnce()
    expect(fakeGl.endQuery).toHaveBeenCalledOnce()
    gpuProfiler.record('render', 12)
    rerender(<AvatarScene />)
    frame(300)
    expect(gpuProfiler.getTimings()).toEqual({})
  })

  it('measures the GPU on the restored context after a context loss', () => {
    const frame = animationFrames()
    render(<AvatarScene measureGpu />)
    frame(100)
    const canvas = rendererInstances[0].domElement
    act(() => { canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })) })
    frame(200)
    expect(rendererInstances[0].render).toHaveBeenCalledOnce()
    expect(fakeGl.getExtension).toHaveBeenCalledOnce()

    act(() => { canvas.dispatchEvent(new Event('webglcontextrestored')) })
    frame(300)
    expect(fakeGl.getExtension).toHaveBeenCalledTimes(2)
    expect(rendererInstances[0].render).toHaveBeenCalledTimes(2)
    expect(fakeGl.clientWaitSync).not.toHaveBeenCalled()
    expect(fakeGl.fenceSync).toHaveBeenCalledTimes(2)
  })

  it('rejects an incompatible Three.js output shader instead of silently losing AO or alpha correction', () => {
    const original = OutputShader.fragmentShader
    onTestFinished(() => {
      OutputShader.fragmentShader = original
      useSettingsStore.setState(useSettingsStore.getInitialState())
    })
    OutputShader.fragmentShader = 'void main() {}'
    const frame = animationFrames()
    useSettingsStore.setState({ ao: 0.5 })
    render(<AvatarScene />)
    expect(() => frame(100)).toThrow(/output shader/i)
  })

  it('disposes AO resources on context loss and uses fresh buffers after restoration', () => {
    const compose = vi.spyOn(EffectComposer.prototype, 'render').mockImplementation(() => {})
    const composers = compose.mock.contexts as EffectComposer[]
    onTestFinished(() => {
      compose.mockRestore()
      useSettingsStore.setState(useSettingsStore.getInitialState())
    })
    const frame = animationFrames()
    useSettingsStore.setState({ ao: 0.5 })
    render(<AvatarScene />)
    frame(100)
    const target = composers[0].readBuffer
    const disposed = vi.fn()
    target.addEventListener('dispose', disposed)
    const canvas = rendererInstances[0].domElement
    act(() => { canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })) })
    expect(disposed).toHaveBeenCalledOnce()
    act(() => { canvas.dispatchEvent(new Event('webglcontextrestored')) })
    frame(200)
    expect(composers[1].readBuffer).not.toBe(target)
  })

  it('scales only AO and denoise, keeping the multisampled scene at full resolution', () => {
    const frame = animationFrames()
    const compose = vi.spyOn(EffectComposer.prototype, 'render')
    const composers = compose.mock.contexts as EffectComposer[]
    onTestFinished(() => {
      compose.mockRestore()
      useSettingsStore.setState(useSettingsStore.getInitialState())
    })
    const { unmount } = render(<AvatarScene />)
    frame(100)
    const renderer = rendererInstances[0]
    expect(renderer.render).toHaveBeenCalledOnce()
    renderer.render.mockClear()
    expect(compose).not.toHaveBeenCalled()
    act(() => useSettingsStore.setState({ ao: 0.5 }))
    frame(200)
    const composer = composers[0]!
    const target = composer.readBuffer
    expect([target.width, target.height, target.samples]).toEqual([800, 600, 4])
    const ao = composer.passes.find(pass => pass instanceof GTAOPass)!
    expect(ao.depthTexture).toBe(target.depthTexture)
    for (const buffer of [ao.gtaoRenderTarget, ao.pdRenderTarget]) {
      expect([buffer.width, buffer.height]).toEqual([200, 150])
    }
    expect(renderer.render).toHaveBeenCalledTimes(4)
    const disposed = vi.fn()
    const container = screen.getByTestId('avatar-scene')
    expect(compose.mock.invocationCallOrder[0]).toBeLessThan(fakeGl.fenceSync.mock.invocationCallOrder[1])
    renderer.setSize.mockClear()
    for (const width of [500, 301]) {
      Object.defineProperties(container, { clientWidth: { value: width, configurable: true }, clientHeight: { value: 200 } })
      window.dispatchEvent(new Event('resize'))
    }
    fakeGl.clientWaitSync.mockReturnValueOnce(fakeGl.TIMEOUT_EXPIRED)
    frame(250)
    expect(renderer.setSize).not.toHaveBeenCalled()
    expect(compose).toHaveBeenCalledOnce()
    act(() => useSettingsStore.setState({ ao: 1 }))
    frame(300)
    expect(renderer.setSize).toHaveBeenCalledExactlyOnceWith(301, 200)
    expect([target.width, target.height, ao.width, ao.height]).toEqual([602, 400, 151, 100])
    expect(composers[1]).toBe(composer)
    renderer.render.mockClear()
    target.addEventListener('dispose', disposed)
    act(() => useSettingsStore.setState({ ao: 0 }))
    frame(400)
    expect(disposed).toHaveBeenCalledOnce()
    expect(renderer.render).toHaveBeenCalledOnce()
    act(() => useSettingsStore.setState({ ao: 0.05 }))
    frame(500)
    const nextTarget = composers[2]!.readBuffer
    expect(nextTarget).not.toBe(target)
    nextTarget.addEventListener('dispose', disposed)
    unmount()
    expect(disposed).toHaveBeenCalledTimes(2)
  })

  it('follows the pixel ratio of the display, with and without AO', () => {
    const frame = animationFrames()
    const compose = vi.spyOn(EffectComposer.prototype, 'render')
    onTestFinished(() => {
      compose.mockRestore()
      useSettingsStore.setState(useSettingsStore.getInitialState())
    })
    act(() => useSettingsStore.setState({ ao: 0.5 }))
    render(<AvatarScene />)
    frame(100)
    const { readBuffer } = compose.mock.contexts[0] as EffectComposer
    expect(readBuffer.width).toBe(800)

    vi.stubGlobal('devicePixelRatio', 1.5)
    const renderer = rendererInstances[0]
    renderer.getPixelRatio = () => 1.5
    const container = screen.getByTestId('avatar-scene')
    Object.defineProperties(container, { clientWidth: { value: 400 }, clientHeight: { value: 300 } })
    window.dispatchEvent(new Event('resize'))
    frame(200)
    expect(renderer.setPixelRatio).toHaveBeenLastCalledWith(1.5)
    expect(readBuffer.width).toBe(600)
  })

  it('ticks tracking before drawing, including when capped, GPU busy or context lost', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(150)
    onTestFinished(() => clock.mockRestore())
    const frame = animationFrames()
    const tickTracking = vi.fn()
    const updateAvatar = vi.fn()
    render(<AvatarScene tickTracking={tickTracking} updateAvatar={updateAvatar} drawingFps={20} />)
    frame(100)
    expect(tickTracking).toHaveBeenCalledBefore(updateAvatar)
    frame(110)
    frame(150)
    fakeGl.clientWaitSync.mockReturnValue(fakeGl.TIMEOUT_EXPIRED)
    frame(200)
    act(() => { rendererInstances[0].domElement.dispatchEvent(new Event('webglcontextlost', { cancelable: true })) })
    frame(250)
    expect(tickTracking.mock.calls).toEqual([[100], [110], [150], [200], [250]])
    expect(frameOutcomes.read(270)).toMatchObject({ draws: 2, early: 1, fence: 1, lost: 1 })
    expect(renderProfiler.getShortestFrameMs()).toBe(10)
    expect(updateAvatar).toHaveBeenCalledTimes(2)
  })

  it('draws every animation frame unless capped, including after switching back', () => {
    const frame = animationFrames()
    const updateAvatar = vi.fn()
    const { rerender } = render(<AvatarScene updateAvatar={updateAvatar} />)
    expect(updateAvatar).not.toHaveBeenCalled()
    frame(100)
    frame(108)
    frame(116)
    expect(updateAvatar).toHaveBeenCalledTimes(3)
    rerender(<AvatarScene drawingFps={20} updateAvatar={updateAvatar} />)
    frame(124)
    frame(165)
    expect(updateAvatar).toHaveBeenCalledTimes(3)
    frame(166)
    expect(updateAvatar).toHaveBeenCalledTimes(4)
    rerender(<AvatarScene drawingFps={null} updateAvatar={updateAvatar} />)
    frame(170)
    frame(174)
    expect(updateAvatar).toHaveBeenCalledTimes(6)
  })

  it('advances the VRM by the Timer delta on each drawn frame', () => {
    const frame = animationFrames()
    timerInstances.length = 0
    const mockVRM = { scene: new Object3D(), humanoid: { normalizedRestPose: {} }, update: vi.fn() }

    const updateAvatar = vi.fn()
    const now = vi.spyOn(performance, 'now').mockReturnValue(12345)
    onTestFinished(() => now.mockRestore())
    render(<AvatarScene vrm={mockVRM as never} drawingFps={60} updateAvatar={updateAvatar} />)
    frame(100)

    expect(updateAvatar).toHaveBeenCalledExactlyOnceWith(12345, 0.016, expect.objectContaining({ camera: expect.objectContaining({ isPerspectiveCamera: true }) }), expect.any(Function))
    expect(updateAvatar).toHaveBeenCalledBefore(mockVRM.update)
    expect(mockVRM.update).toHaveBeenCalledBefore(rendererInstances[0].render)
    expect(timerInstances[0].update).toHaveBeenCalledWith(100)
    expect(mockVRM.update).toHaveBeenCalledWith(0.016)
    for (const [time, delta, expected] of [[200, 2, 0.1], [300, -1, 0]]) {
      timerInstances[0].getDelta.mockReturnValue(delta)
      frame(time)
      expect(mockVRM.update).toHaveBeenLastCalledWith(expected)
      expect(updateAvatar.mock.lastCall?.[1]).toBe(expected)
    }
  })

  it('skips all draw work until the previous batch finishes, then resumes without catching up', () => {
    const frame = animationFrames()
    const vrm = { scene: new Object3D(), humanoid: { normalizedRestPose: {} }, update: vi.fn() }
    const updateAvatar = vi.fn()
    const controls = vi.spyOn(CameraRig.prototype, 'update')
    onTestFinished(() => controls.mockRestore())
    const { unmount } = render(<AvatarScene drawingFps={120} vrm={vrm as never} updateAvatar={updateAvatar} />)
    const renderer = rendererInstances[0]
    frame(100)
    fakeGl.clientWaitSync.mockReturnValue(fakeGl.TIMEOUT_EXPIRED)
    frame(110)
    frame(120)
    const work = [controls, updateAvatar, vrm.update, renderer.render, fakeGl.fenceSync, timerInstances.at(-1)!.update]
    for (const fn of work) expect(fn).toHaveBeenCalledOnce()
    const sync = fakeGl.fenceSync.mock.results[0].value
    expect(fakeGl.fenceSync).toHaveBeenCalledWith(fakeGl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    expect(fakeGl.clientWaitSync.mock.calls).toEqual([[sync, 0, 0], [sync, 0, 0]])
    expect(fakeGl.deleteSync).not.toHaveBeenCalled()

    fakeGl.clientWaitSync.mockReturnValue(fakeGl.CONDITION_SATISFIED)
    frame(130)
    expect(fakeGl.deleteSync).toHaveBeenCalledExactlyOnceWith(sync)
    for (const fn of work) expect(fn).toHaveBeenCalledTimes(2)
    unmount()
    expect(fakeGl.deleteSync).toHaveBeenCalledTimes(2)
    expect(fakeGl.deleteSync.mock.lastCall?.[0]).toBe(fakeGl.fenceSync.mock.results[1].value)
  })

  it('offers reload for a stalled draw but never submits over it', () => {
    const frame = animationFrames()
    render(<AvatarScene />)
    frame(100)
    fakeGl.clientWaitSync.mockReturnValue(fakeGl.TIMEOUT_EXPIRED)
    frame(120)
    expect(screen.queryByRole('button', { name: /reload/i })).not.toBeInTheDocument()
    frame(5000)
    frame(10000)
    expect(screen.getByRole('button', { name: /reload/i })).toBeVisible()
    expect(rendererInstances[0].render).toHaveBeenCalledOnce()
    fakeGl.clientWaitSync.mockReturnValue(fakeGl.ALREADY_SIGNALED)
    frame(10010)
    expect(screen.queryByRole('button', { name: /reload/i })).not.toBeInTheDocument()
    expect(rendererInstances[0].render).toHaveBeenCalledTimes(2)
  })

  it.each(['null fence', 'failed wait'])('limits drawing to the lowest cap after a %s until restore', (failure) => {
    const frame = animationFrames()
    if (failure === 'null fence') fakeGl.fenceSync.mockReturnValueOnce(null)
    else fakeGl.clientWaitSync.mockReturnValueOnce(fakeGl.WAIT_FAILED)
    render(<AvatarScene />)
    const { render: draw, domElement } = rendererInstances[0]
    frame(100)
    frame(110)
    frame(166)
    expect(draw).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent('15 FPS')
    if (failure === 'failed wait') expect(fakeGl.deleteSync).toHaveBeenCalledExactlyOnceWith(fakeGl.fenceSync.mock.results[0].value)
    frame(167)
    frame(180)
    expect(draw).toHaveBeenCalledTimes(2)
    expect(fakeGl.fenceSync).toHaveBeenCalledOnce()

    act(() => { domElement.dispatchEvent(new Event('webglcontextlost', { cancelable: true })) })
    act(() => { domElement.dispatchEvent(new Event('webglcontextrestored')) })
    frame(190)
    frame(200)
    expect(draw).toHaveBeenCalledTimes(4)
    expect(fakeGl.fenceSync).toHaveBeenCalledTimes(3)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('captures the base camera but presents the normal camera in the same fenced batch', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(120)
    onTestFinished(() => now.mockRestore())
    const frame = animationFrames()
    const ref = createRef<AvatarSceneHandle>()
    const updateAvatar = vi.fn()
    render(<AvatarScene ref={ref} drawingFps={120} updateAvatar={updateAvatar} />)
    const renderer = rendererInstances[0]
    const { toBlob } = renderer.domElement
    frame(100)
    const blob = ref.current!.captureThumbnail()
    fakeGl.clientWaitSync.mockReturnValueOnce(fakeGl.TIMEOUT_EXPIRED)
    frame(110)
    expect(renderer.render).toHaveBeenCalledOnce()
    expect(toBlob).not.toHaveBeenCalled()
    frame(120)
    expect(renderer.render).toHaveBeenCalledTimes(3)
    expect(renderer.render.mock.calls[1][1]).toBe(updateAvatar.mock.lastCall?.[2].camera)
    expect(toBlob).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 'image/jpeg', 0.7)
    expect(renderer.render.mock.invocationCallOrder[1]).toBeLessThan(toBlob.mock.invocationCallOrder[0])
    expect(toBlob.mock.invocationCallOrder[0]).toBeLessThan(renderer.render.mock.invocationCallOrder[2])
    expect(renderer.render.mock.calls[2][1]).toBe(renderer.render.mock.calls[0][1])
    expect(frameOutcomes.read(140).draws).toBe(2)
    expect(fakeGl.fenceSync).toHaveBeenCalledTimes(2)
    expect(renderer.render.mock.invocationCallOrder[2]).toBeLessThan(fakeGl.fenceSync.mock.invocationCallOrder[1])
    fakeGl.clientWaitSync.mockReturnValueOnce(fakeGl.TIMEOUT_EXPIRED)
    frame(130)
    expect(updateAvatar).toHaveBeenCalledTimes(2)
    expect(renderer.render).toHaveBeenCalledTimes(3)
    frame(140)
    expect(updateAvatar).toHaveBeenCalledTimes(3)
    await expect(blob).resolves.toBeInstanceOf(Blob)
  })

  it('cancels an unfinished JPEG on unmount without blocking normal draws during encoding', async () => {
    const frame = animationFrames()
    const ref = createRef<AvatarSceneHandle>()
    const { unmount } = render(<AvatarScene ref={ref} />)
    const { domElement, render: draw } = rendererInstances[0]
    domElement.toBlob.mockImplementationOnce(() => {})
    const request = ref.current!.captureThumbnail()
    frame(100)
    frame(120)
    expect(draw).toHaveBeenCalledTimes(3)
    expect(domElement.toBlob).toHaveBeenCalledOnce()
    unmount()
    domElement.toBlob.mock.calls[0][0](new Blob(['stale']))
    await expect(request).rejects.toThrow()
  })

  it('rejects superseded thumbnails and never captures a replacement avatar', async () => {
    const frame = animationFrames()
    const ref = createRef<AvatarSceneHandle>()
    const vrm = { scene: new Object3D(), humanoid: { normalizedRestPose: {} }, update: vi.fn() }
    const { rerender, unmount } = render(<AvatarScene ref={ref} vrm={vrm as never} />)
    const first = ref.current!.captureThumbnail()
    const second = ref.current!.captureThumbnail()
    rerender(<AvatarScene ref={ref} vrm={{ ...vrm, scene: new Object3D() } as never} />)
    frame(100)
    const last = ref.current!.captureThumbnail()
    unmount()
    for (const request of [first, second, last]) await expect(request).rejects.toThrow()
    expect(rendererInstances[0].domElement.toBlob).not.toHaveBeenCalled()
  })
})

describe('AvatarScene background', () => {
  beforeEach(() => {
    rendererInstances.length = 0
    sceneInstances.length = 0
  })

  it('shows an image background through a transparent canvas', () => {
    render(<AvatarScene backgroundType="image" backgroundImageUrl="blob:http://localhost/bg" />)

    expect(screen.getByTestId('avatar-scene').style.backgroundImage).toContain('blob:http://localhost/bg')
    expect(sceneInstances[0].background).toBeNull()
    expect(rendererInstances[0].setClearColor).toHaveBeenLastCalledWith(0x000000, 0)
  })

  it('falls back to the solid color when the image URL is missing', () => {
    render(<AvatarScene backgroundType="image" backgroundColor="#00ff00" />)

    expect(screen.getByTestId('avatar-scene').style.backgroundImage).toBe('')
    expect(sceneInstances[0].background).not.toBeNull()
    expect(rendererInstances[0].setClearColor).toHaveBeenLastCalledWith(0x000000, 1)
  })
})
