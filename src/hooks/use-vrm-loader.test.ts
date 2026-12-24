import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createElement, useEffect } from 'react'
import { render, renderHook, act } from '@testing-library/react'
import { BufferGeometry, Group, Mesh, Texture } from 'three'
import { MToonMaterial, VRMExpressionManager, VRMUtils, type VRM } from '@pixiv/three-vrm'
import { useVRMLoader, type UseVRMLoaderResult } from './use-vrm-loader'
import { ExpressionRouter } from '../lib/avatar/expression-router'
import type { StoredVRM } from '../lib/vrm/vrm-storage'

const createMockVRM = () => ({
  scene: {
    traverse: vi.fn((callback: (obj: unknown) => void) => {
      callback({
        geometry: { dispose: vi.fn() },
        material: { dispose: vi.fn() },
      })
    }),
  },
  meta: { name: 'Test VRM' },
})

const vrmFile = () => new File(['vrm'], 'avatar.vrm')

const mockParse = vi.fn<(data: ArrayBuffer) => Promise<unknown>>()

vi.mock('@pixiv/three-vrm', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@pixiv/three-vrm')>()),
  VRMLoaderPlugin: vi.fn(),
}))

const mockSaveVRM = vi.fn().mockResolvedValue(1)
const mockLoadVRMFromDB = vi.fn().mockResolvedValue(null)
const mockUpdateLastUsed = vi.fn().mockResolvedValue(undefined)

vi.mock('../lib/vrm/vrm-storage', () => ({
  saveVRM: (...args: unknown[]) => mockSaveVRM(...args),
  loadVRM: (...args: unknown[]) => mockLoadVRMFromDB(...args),
  updateLastUsed: (...args: unknown[]) => mockUpdateLastUsed(...args),
}))

vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class MockGLTFLoader {
    register() {
      return this
    }
    parseAsync(data: ArrayBuffer) {
      return mockParse(data)
    }
  },
}))

describe('useVRMLoader', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockParse.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('parses the bytes of a file into a VRM', async () => {
    const mockVRM = createMockVRM()
    const data = new ArrayBuffer(8)
    mockParse.mockResolvedValue({ userData: { vrm: mockVRM } })
    const { result } = renderHook(() => useVRMLoader())
    const file = vrmFile()
    file.arrayBuffer = vi.fn().mockResolvedValue(data)

    await act(async () => {
      await result.current.loadFromFile(file)
    })

    expect(mockParse).toHaveBeenCalledExactlyOnceWith(data)
    expect(result.current.vrm).toBe(mockVRM)
  })

  it('leaves unbound wink morphs alone when tracking a blink', async () => {
    const mesh = new Mesh()
    mesh.morphTargetDictionary = { ウィンク: 0, ウィンク右: 1 }
    mesh.morphTargetInfluences = [0, 0]
    const expressionManager = new VRMExpressionManager()
    const vrm = { scene: new Group().add(mesh), expressionManager, meta: { metaVersion: '1' } }
    mockParse.mockResolvedValue({ userData: { vrm } })
    const { result } = renderHook(() => useVRMLoader())
    await act(async () => {
      await result.current.loadFromFile(vrmFile())
    })

    const router = new ExpressionRouter(result.current.vrm!)
    router.update({ blendshapes: { eyeBlinkLeft: 1, eyeBlinkRight: 1 }, gaze: { x: 0, y: 0 } })
    expressionManager.update()
    expect.soft(router.capabilities.presetBlink).toBe(false)
    expect(mesh.morphTargetInfluences).toEqual([0, 0])
  })

  it('disposes the MToon textures of the previous VRM', async () => {
    // MToon keeps its textures in uniforms behind prototype getters.
    const texture = new Texture()
    const disposeTexture = vi.spyOn(texture, 'dispose')
    const scene = new Group()
    scene.add(new Mesh(new BufferGeometry(), new MToonMaterial({ map: texture })))
    mockParse
      .mockResolvedValueOnce({ userData: { vrm: { scene } } })
      .mockResolvedValueOnce({ userData: { vrm: createMockVRM() } })

    const { result } = renderHook(() => useVRMLoader())
    await act(async () => {
      await result.current.loadFromFile(vrmFile())
    })
    await act(async () => {
      await result.current.loadFromFile(vrmFile())
    })

    expect(disposeTexture).toHaveBeenCalled()
  })

  it('disposes the previous VRM after the scene removes it', async () => {
    // A frame between the dispose and the removal uploads the disposed
    // geometries and textures again, and nothing frees them later.
    const displayScene = new Group()
    const first = { scene: new Group() }
    let attachedAtDispose: boolean | undefined
    vi.spyOn(VRMUtils, 'deepDispose').mockImplementation((object) => {
      if (object === first.scene) attachedAtDispose = first.scene.parent !== null
    })
    mockParse
      .mockResolvedValueOnce({ userData: { vrm: first } })
      .mockResolvedValueOnce({ userData: { vrm: { scene: new Group() } } })

    // Mirrors page.tsx and its child AvatarScene, which adds vrm.scene in an
    // effect and removes it in the cleanup.
    function SceneChild({ vrm }: { vrm: VRM | null }) {
      useEffect(() => {
        if (!vrm) return
        displayScene.add(vrm.scene)
        return () => {
          displayScene.remove(vrm.scene)
        }
      }, [vrm])
      return null
    }
    let loader!: UseVRMLoaderResult
    function Page() {
      loader = useVRMLoader()
      return createElement(SceneChild, { vrm: loader.vrm })
    }
    render(createElement(Page))

    await act(async () => {
      await loader.loadFromFile(vrmFile())
    })
    await act(async () => {
      await loader.loadFromFile(vrmFile())
    })

    expect(attachedAtDispose).toBe(false)
  })

  it('should reject invalid/corrupted VRM files', async () => {
    mockParse.mockRejectedValue(new Error('Invalid VRM file'))

    const { result } = renderHook(() => useVRMLoader())

    await act(async () => {
      await result.current.loadFromFile(vrmFile()).catch(() => {})
    })

    expect(result.current.error).not.toBeNull()
    expect(result.current.error?.message).toBe('Invalid VRM file')
    expect(result.current.vrm).toBeNull()
    expect(result.current.loading).toBe(false)
  })

  it('should handle GLTF without VRM data', async () => {
    mockParse.mockResolvedValue({ userData: {} })

    const { result } = renderHook(() => useVRMLoader())

    await act(async () => {
      await result.current.loadFromFile(vrmFile()).catch(() => {})
    })

    expect(result.current.error).not.toBeNull()
    expect(result.current.error?.message).toContain('VRM')
    expect(result.current.vrm).toBeNull()
  })

  describe('loadFromFile persistence', () => {
    it('should persist ArrayBuffer to IndexedDB after file load', async () => {
      const mockVRM = createMockVRM()
      mockSaveVRM.mockResolvedValue(42)

      mockParse.mockResolvedValue({ userData: { vrm: mockVRM } })

      const { result } = renderHook(() => useVRMLoader())
      const mockBuffer = new ArrayBuffer(8)
      const mockFile = new File(['vrm-data'], 'avatar.vrm', { type: 'model/gltf-binary' })
      mockFile.arrayBuffer = vi.fn().mockResolvedValue(mockBuffer)

      await act(async () => {
        await result.current.loadFromFile(mockFile)
      })

      // saveVRM() runs after loadFromFile() resolves.
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0))
      })

      expect(mockSaveVRM).toHaveBeenCalledWith(
        expect.any(ArrayBuffer),
        expect.any(Blob),
        'avatar.vrm',
        mockFile.size
      )
      expect(result.current.lastSavedId).toBe(42)
    })

    it.each([
      [new DOMException('', 'QuotaExceededError'), /Not enough browser storage/],
      [new Error('blocked'), /Could not save this avatar/],
    ])('shows the VRM and reports a failed save until another VRM replaces it (%s)', async (cause, message) => {
      const mockVRM = createMockVRM()
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      mockSaveVRM.mockRejectedValueOnce(cause)
      mockParse.mockResolvedValue({ userData: { vrm: mockVRM } })
      const { result } = renderHook(() => useVRMLoader())

      await act(() => result.current.loadFromFile(vrmFile()))
      expect(result.current.vrm).toBe(mockVRM)
      expect(result.current.saveError).toMatch(message)

      mockParse.mockRejectedValueOnce(new Error('corrupt'))
      await act(() => result.current.loadFromFile(vrmFile()).catch(() => {}))
      expect(result.current.saveError).toMatch(message)

      mockParse.mockResolvedValue({ userData: { vrm: createMockVRM() } })
      await act(() => result.current.loadFromFile(vrmFile()))
      expect(result.current.saveError).toBeUndefined()
    })

    it('does not blame the shown VRM for a late save failure of the previous one', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const save = Promise.withResolvers<number>()
      mockSaveVRM.mockReturnValueOnce(save.promise)
      mockParse.mockImplementation(async () => ({ userData: { vrm: createMockVRM() } }))
      const { result } = renderHook(() => useVRMLoader())
      await act(() => result.current.loadFromFile(vrmFile()))
      await act(() => result.current.loadFromFile(vrmFile()))

      await act(async () => save.reject(new Error('blocked')))

      expect(result.current.saveError).toBeUndefined()
    })

    it('clears loading when the file read fails', async () => {
      const { result } = renderHook(() => useVRMLoader())
      const file = new File([], 'avatar.vrm')
      file.arrayBuffer = vi.fn().mockRejectedValue(new Error('file read failed'))

      await act(async () => {
        await result.current.loadFromFile(file).catch(() => {})
      })

      expect(result.current.loading).toBe(false)
      expect(result.current.error?.message).toBe('file read failed')
    })
  })

  describe('loadFromStorage', () => {
    it('should load VRM from IndexedDB by ID', async () => {
      const mockVRM = createMockVRM()
      const stored: StoredVRM = {
        id: 5,
        data: new ArrayBuffer(100),
        thumbnail: new Blob([], { type: 'image/jpeg' }),
        name: 'stored.vrm',
        size: 100,
        createdAt: Date.now(),
        lastUsedAt: Date.now(),
      }
      mockLoadVRMFromDB.mockResolvedValue(stored)

      mockParse.mockResolvedValue({ userData: { vrm: mockVRM } })

      const { result } = renderHook(() => useVRMLoader())

      await act(async () => {
        await result.current.loadFromStorage(5)
      })

      expect(mockLoadVRMFromDB).toHaveBeenCalledWith(5)
      expect(result.current.vrm).toBe(mockVRM)
      expect(mockUpdateLastUsed).toHaveBeenCalledWith(5)
      expect(result.current.lastSavedId).toBe(5)
    })

    it('should set error when VRM not found in storage', async () => {
      mockLoadVRMFromDB.mockResolvedValue(null)

      const { result } = renderHook(() => useVRMLoader())

      await act(async () => {
        await result.current.loadFromStorage(999).catch(() => {})
      })

      expect(result.current.error).not.toBeNull()
      expect(result.current.error?.message).toBe('VRM not found in storage')
      expect(result.current.loading).toBe(false)
    })

    it('clears loading when the IndexedDB read fails', async () => {
      mockLoadVRMFromDB.mockRejectedValueOnce(new Error('IndexedDB unavailable'))

      const { result } = renderHook(() => useVRMLoader())

      await act(async () => {
        await result.current.loadFromStorage(1).catch(() => {})
      })

      expect(result.current.loading).toBe(false)
      expect(result.current.error?.message).toBe('IndexedDB unavailable')
    })
  })

  it('should set loading true during load operation', async () => {
    const pending = Promise.withResolvers<unknown>()
    mockParse.mockReturnValue(pending.promise)
    const { result } = renderHook(() => useVRMLoader())

    let load!: Promise<void>
    await act(async () => {
      load = result.current.loadFromFile(vrmFile())
    })
    expect(result.current.loading).toBe(true)

    await act(async () => {
      pending.resolve({ userData: { vrm: createMockVRM() } })
      await load
    })
    expect(result.current.loading).toBe(false)
  })
})
