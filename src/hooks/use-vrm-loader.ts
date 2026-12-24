import { useState, useCallback, useEffect } from 'react'
import type { VRM } from '@pixiv/three-vrm'
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { saveVRM, loadVRM as loadVRMFromDB, updateLastUsed } from '../lib/vrm/vrm-storage'

export interface UseVRMLoaderResult {
  /** Disposed when a new VRM replaces it or when the hook unmounts. */
  vrm: VRM | null
  loading: boolean
  error: Error | null
  /** Also saves the file to IndexedDB after the VRM loads. A failed save only logs a warning. */
  loadFromFile: (file: File) => Promise<void>
  loadFromStorage: (id: number) => Promise<void>
  /** IndexedDB ID of the VRM from the last successful file save or storage load. */
  lastSavedId: number | null
}

const loader = new GLTFLoader().register((parser) => new VRMLoaderPlugin(parser))

export function useVRMLoader(): UseVRMLoaderResult {
  const [vrm, setVrm] = useState<VRM | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [lastSavedId, setLastSavedId] = useState<number | null>(null)

  // The caller's child AvatarScene removes vrm.scene in its effect cleanup, and
  // child cleanups run first. Disposing earlier, as in a setVrm updater, leaves
  // a gap in which a frame uploads the disposed resources again and leaks them.
  // deepDispose also frees the textures in MToon uniforms, which a walk over
  // Object.values(material) does not reach.
  useEffect(() => {
    if (!vrm) return
    return () => VRMUtils.deepDispose(vrm.scene)
  }, [vrm])

  const load = useCallback(async (read: () => Promise<ArrayBuffer>): Promise<ArrayBuffer> => {
    setLoading(true)
    setError(null)
    try {
      const data = await read()
      const gltf = await loader.parseAsync(data, '')
      const loadedVrm = gltf.userData.vrm as VRM | undefined
      if (!loadedVrm) throw new Error('File does not contain VRM data. Please provide a valid VRM file.')
      setVrm(loadedVrm)
      setError(null)
      return data
    } catch (cause) {
      const errorObj = cause instanceof Error ? cause : new Error(String(cause))
      setError(errorObj)
      throw errorObj
    } finally {
      setLoading(false)
    }
  }, [])

  const loadFromFile = useCallback(
    async (file: File): Promise<void> => {
      const data = await load(() => file.arrayBuffer())

      // page.tsx replaces this empty thumbnail with a canvas capture.
      const placeholderThumb = new Blob([], { type: 'image/jpeg' })
      saveVRM(data, placeholderThumb, file.name, file.size)
        .then((id) => setLastSavedId(id))
        .catch(console.warn)
    },
    [load]
  )

  const loadFromStorage = useCallback(
    async (id: number): Promise<void> => {
      await load(async () => {
        const stored = await loadVRMFromDB(id)
        if (!stored) throw new Error('VRM not found in storage')
        return stored.data
      })

      updateLastUsed(id).catch(console.warn)
      setLastSavedId(id)
    },
    [load]
  )

  return { vrm, loading, error, loadFromFile, loadFromStorage, lastSavedId }
}
