import { ambientControl, lightControl, savedLightLevel, type LightingKey } from '../lib/lighting'
import { validFraming, type CameraFraming } from '../lib/camera/framing'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type BackgroundType = 'solid' | 'transparent' | 'image'

const cameraFollowModes = ['off', 'position', 'position-and-angle'] as const
type CameraFollow = (typeof cameraFollowModes)[number]

const DEFAULT_CAMERA_FOLLOW: CameraFollow = 'position'

interface SettingsState {
  light: number
  ambient: number
  setLighting: (key: LightingKey, value: number) => void

  smoothing: number
  faceTrackingEnabled: boolean
  poseTrackingEnabled: boolean
  handTrackingEnabled: boolean

  backgroundType: BackgroundType
  backgroundColor: string
  backgroundImageUrl?: string

  cameraFollow: CameraFollow
  setCameraFollow: (mode: CameraFollow) => void
  cameraFraming: CameraFraming | null

  trackingFps: number
  drawingFps: number

  panelVisible: boolean

  /** IndexedDB ID of the VRM that page.tsx loads on startup. */
  lastVrmId: number | null

  setSmoothing: (value: number) => void
  setFaceTrackingEnabled: (enabled: boolean) => void
  setPoseTrackingEnabled: (enabled: boolean) => void
  setHandTrackingEnabled: (enabled: boolean) => void

  setBackgroundType: (type: BackgroundType) => void
  setBackgroundColor: (color: string) => void
  setBackgroundImageUrl: (url: string | undefined) => void

  setCameraFraming: (framing: CameraFraming | null) => void

  setTrackingFps: (fps: number) => void
  setDrawingFps: (fps: number) => void

  setPanelVisible: (visible: boolean) => void
  togglePanel: () => void

  setLastVrmId: (id: number | null) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist<SettingsState, [], [], Partial<SettingsState>>(
    (set) => ({
      light: lightControl.initial,
      ambient: ambientControl.initial,
      setLighting: (key, value) => set({ [key]: value }),

      smoothing: 0.5,
      faceTrackingEnabled: true,
      poseTrackingEnabled: true,
      handTrackingEnabled: false,

      backgroundType: 'solid',
      backgroundColor: '#1a1a2e',
      backgroundImageUrl: undefined,

      cameraFollow: DEFAULT_CAMERA_FOLLOW,
      setCameraFollow: (cameraFollow) => set({ cameraFollow }),
      cameraFraming: null,

      trackingFps: 30,
      drawingFps: 60,

      panelVisible: true,

      lastVrmId: null,

      setSmoothing: (smoothing) => set({ smoothing }),
      setFaceTrackingEnabled: (faceTrackingEnabled) => set({ faceTrackingEnabled }),
      setPoseTrackingEnabled: (poseTrackingEnabled) => set({ poseTrackingEnabled }),
      setHandTrackingEnabled: (handTrackingEnabled) => set({ handTrackingEnabled }),

      setBackgroundType: (backgroundType) => set({ backgroundType }),
      setBackgroundColor: (backgroundColor) => set({ backgroundColor }),
      setBackgroundImageUrl: (backgroundImageUrl) => set({ backgroundImageUrl }),

      setCameraFraming: (cameraFraming) => set({ cameraFraming }),

      setTrackingFps: (trackingFps) => set({ trackingFps }),
      setDrawingFps: (drawingFps) => set({ drawingFps }),

      setPanelVisible: (panelVisible) => set({ panelVisible }),
      togglePanel: () => set((state) => ({ panelVisible: !state.panelVisible })),

      setLastVrmId: (lastVrmId) => set({ lastVrmId }),
    }),
    // The default localStorage storage is synchronous, so the store hydrates
    // when this module loads, before the first client render.
    {
      name: 'animovi-settings',
      version: 1,
      migrate: (state) => {
        const { cameraY, cameraZ, cameraAutoFrame, ...rest } = state as Record<string, unknown>
        return rest as Partial<SettingsState>
      },
      // A blob: URL dies with the page, so a stored one never loads after a reload.
      partialize: ({ backgroundImageUrl: _, ...persisted }) => persisted,
      // Earlier versions stored the URL. Ignore it.
      merge: (persisted, current) => {
        const saved = persisted as Partial<SettingsState> | undefined
        return {
          ...current,
          ...saved,
          light: savedLightLevel(saved?.light, lightControl),
          ambient: savedLightLevel(saved?.ambient, ambientControl),
          cameraFollow: saved?.cameraFollow && cameraFollowModes.includes(saved.cameraFollow)
            ? saved.cameraFollow : DEFAULT_CAMERA_FOLLOW,
          cameraFraming: validFraming(saved?.cameraFraming) ? saved.cameraFraming : null,
          backgroundImageUrl: current.backgroundImageUrl,
        }
      },
    }
  )
)
