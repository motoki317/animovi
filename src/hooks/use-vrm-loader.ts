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
  /** Why the shown VRM will be missing after a reload. */
  saveError: string | undefined
  /** Also saves the file to IndexedDB after the VRM loads. A failed save sets `saveError`. */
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
  const [saveFailure, setSaveFailure] = useState<{ vrm: WeakRef<VRM>; message: string }>()
  const [lastSavedId, setLastSavedId] = useState<number | null>(null)

  // AvatarScene, a child, removes vrm.scene in its effect cleanup, which runs before this one.
  // Disposing any earlier lets a frame upload the resources again and leak them.
  useEffect(() => {
    if (!vrm) return
    return () => VRMUtils.deepDispose(vrm.scene)
  }, [vrm])

  const load = useCallback(async (read: () => Promise<ArrayBuffer>) => {
    setLoading(true)
    setError(null)
    try {
      const data = await read()
      const gltf = await loader.parseAsync(data, '')
      const loadedVrm = gltf.userData.vrm as VRM | undefined
      if (!loadedVrm) throw new Error('File does not contain VRM data. Please provide a valid VRM file.')
      setVrm(loadedVrm)
      setError(null)
      return { data, vrm: loadedVrm }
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
      const { data, vrm } = await load(() => file.arrayBuffer())

      // page.tsx replaces this empty thumbnail with a canvas capture.
      const placeholderThumb = new Blob([], { type: 'image/jpeg' })
      saveVRM(data, placeholderThumb, file.name, file.size)
        .then((id) => setLastSavedId(id))
        .catch((cause) => {
          console.warn(cause)
          const message = cause instanceof DOMException && cause.name === 'QuotaExceededError'
            ? 'Not enough browser storage to save this avatar. Delete a saved avatar or free up space, then import it again.'
            : 'Could not save this avatar. Check browser storage permissions, then import it again.'
          setSaveFailure({ vrm: new WeakRef(vrm), message })
        })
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

  const saveError = saveFailure?.vrm.deref() === vrm ? saveFailure?.message : undefined
  return { vrm, loading, error, saveError, loadFromFile, loadFromStorage, lastSavedId }
}
