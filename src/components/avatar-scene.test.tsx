import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { useSettingsStore } from '../stores/settings-store'
import { AmbientLight, DirectionalLight, Object3D, BoxGeometry, Mesh, Vector2, Vector3 } from 'three'
import { describe, it, expect, vi, beforeEach, onTestFinished } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { StrictMode, createRef } from 'react'
import { AvatarScene, type AvatarSceneHandle } from './avatar-scene'

const rendererInstances: {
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

describe('AvatarScene', () => {
  beforeEach(() => {
    rendererInstances.length = 0
    vi.clearAllMocks()
  })

  it('should render canvas element', () => {
    render(<AvatarScene />)

    const container = screen.getByTestId('avatar-scene')
    expect(container).toBeDefined()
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

  it('should accept background props', () => {
    render(<AvatarScene backgroundType="solid" backgroundColor="#00ff00" />)

    const container = screen.getByTestId('avatar-scene')
    expect(container).toBeDefined()
  })

  it('should support transparent background', () => {
    render(<AvatarScene backgroundType="transparent" />)

    const container = screen.getByTestId('avatar-scene')
    expect(container).toBeDefined()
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
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    onTestFinished(() => { vi.unstubAllGlobals() })
    const { rerender } = render(<AvatarScene />)
    frames.shift()!(100)
    expect(fakeGl.beginQuery).not.toHaveBeenCalled()

    rerender(<AvatarScene measureGpu />)
    frames.shift()!(200)
    expect(fakeGl.beginQuery).toHaveBeenCalledOnce()
    expect(fakeGl.endQuery).toHaveBeenCalledOnce()
  })

  it('measures the GPU on the restored context after a context loss', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    onTestFinished(() => { vi.unstubAllGlobals() })
    render(<AvatarScene measureGpu />)
    frames.shift()!(100)
    const canvas = rendererInstances[0].domElement
    act(() => { canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })) })
    frames.shift()!(200)
    expect(fakeGl.getExtension).toHaveBeenCalledOnce()

    act(() => { canvas.dispatchEvent(new Event('webglcontextrestored')) })
    frames.shift()!(300)
    expect(fakeGl.getExtension).toHaveBeenCalledTimes(2)
  })

  it('allocates and resizes multisampled AO buffers only while enabled', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    const composers: EffectComposer[] = []
    const compose = vi.spyOn(EffectComposer.prototype, 'render').mockImplementation(function (this: EffectComposer) {
      composers.push(this)
    })
    onTestFinished(() => {
      compose.mockRestore()
      vi.unstubAllGlobals()
      useSettingsStore.setState(useSettingsStore.getInitialState())
    })
    const { unmount } = render(<AvatarScene />)
    const frame = (at: number) => frames.shift()!(at)
    frame(100)
    expect(rendererInstances[0].render).toHaveBeenCalledTimes(1)
    expect(compose).not.toHaveBeenCalled()
    act(() => useSettingsStore.setState({ ao: 0.5 }))
    frame(200)
    const composer = composers[0]!
    const output = composer.passes.find(pass => pass instanceof OutputPass)!
    expect(output.material.fragmentShader).not.toContain('sRGBTransferOETF( gl_FragColor )')
    expect(output.material.fragmentShader).toContain('gl_FragColor.rgb / max(gl_FragColor.a,')
    const target = composer.readBuffer
    expect([target.width, target.height, target.samples]).toEqual([800, 600, 4])
    const ao = composer.passes.find(pass => pass instanceof GTAOPass)!
    expect(ao.depthTexture).toBe(target.depthTexture)
    expect(ao.blendIntensity).toBe(0.5)
    const disposed = vi.fn()
    const container = screen.getByTestId('avatar-scene')
    Object.defineProperties(container, { clientWidth: { value: 300 }, clientHeight: { value: 200 } })
    window.dispatchEvent(new Event('resize'))
    expect([target.width, target.height, ao.width, ao.height]).toEqual([600, 400, 600, 400])
    target.addEventListener('dispose', disposed)
    act(() => useSettingsStore.setState({ ao: 1 }))
    frame(300)
    expect(composers[1]).toBe(composer)
    expect(ao.blendIntensity).toBe(1)
    act(() => useSettingsStore.setState({ ao: 0 }))
    frame(400)
    expect(disposed).toHaveBeenCalledOnce()
    expect(rendererInstances[0].render).toHaveBeenCalledTimes(2)
    act(() => useSettingsStore.setState({ ao: 0.05 }))
    frame(500)
    const nextTarget = composers[2]!.readBuffer
    expect(nextTarget).not.toBe(target)
    nextTarget.addEventListener('dispose', disposed)
    unmount()
    expect(disposed).toHaveBeenCalledTimes(2)
  })

  it('draws every animation frame unless capped, including after switching back', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    onTestFinished(() => { vi.unstubAllGlobals() })
    const updateAvatar = vi.fn()
    const { rerender } = render(<AvatarScene updateAvatar={updateAvatar} />)
    const frame = (at: number) => frames.shift()!(at)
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
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    timerInstances.length = 0
    const mockVRM = { scene: new Object3D(), humanoid: { normalizedRestPose: {} }, update: vi.fn() }

    const updateAvatar = vi.fn()
    const now = vi.spyOn(performance, 'now').mockReturnValue(12345)
    onTestFinished(() => now.mockRestore())
    render(<AvatarScene vrm={mockVRM as never} drawingFps={60} updateAvatar={updateAvatar} />)
    frames.splice(0).forEach((cb) => cb(100))

    expect(updateAvatar).toHaveBeenCalledExactlyOnceWith(12345, 0.016, expect.objectContaining({ camera: expect.objectContaining({ isPerspectiveCamera: true }) }), expect.any(Function))
    expect(updateAvatar).toHaveBeenCalledBefore(mockVRM.update)
    expect(mockVRM.update).toHaveBeenCalledBefore(rendererInstances[0].render)
    expect(timerInstances[0].update).toHaveBeenCalledWith(100)
    expect(mockVRM.update).toHaveBeenCalledWith(0.016)
    for (const [time, delta, expected] of [[200, 2, 0.1], [300, -1, 0]]) {
      timerInstances[0].getDelta.mockReturnValue(delta)
      frames.splice(0).forEach((cb) => cb(time))
      expect(mockVRM.update).toHaveBeenLastCalledWith(expected)
      expect(updateAvatar.mock.lastCall?.[1]).toBe(expected)
    }
  })

  it('captures a thumbnail from a frame drawn in the same task', async () => {
    const ref = createRef<AvatarSceneHandle>()
    render(<AvatarScene ref={ref} />)
    const renderer = rendererInstances[0]
    renderer.render.mockClear()

    const blob = ref.current!.captureThumbnail()

    // The drawing buffer is not preserved, so toBlob() must run before the browser composites.
    expect(renderer.render).toHaveBeenCalledTimes(1)
    expect(renderer.domElement.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.7)
    expect(renderer.render.mock.invocationCallOrder[0])
      .toBeLessThan(renderer.domElement.toBlob.mock.invocationCallOrder[0])
    await expect(blob).resolves.toBeInstanceOf(Blob)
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
