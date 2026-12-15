import { followControls, cameraFollowModes, DEFAULT_CAMERA_FOLLOW, type CameraFollow } from '../lib/camera/follow-controls'
import { lightingControls } from '../lib/lighting'
import { drawingCap, smoothingControl, trackingRate } from '../lib/tracking-controls'
import { restoreControls, validSliderValue } from '../lib/slider-control'
import { validFraming, type CameraFraming } from '../lib/camera/framing'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type BackgroundType = 'solid' | 'transparent' | 'image'

const sliderControls = [...lightingControls, ...followControls, trackingRate, smoothingControl]
export type SettingsControl = typeof sliderControls[number]
type SliderKey = SettingsControl['key']

interface SettingsState extends Record<SliderKey, number> {
  setSlider: (key: SliderKey, value: number) => void

  faceTrackingEnabled: boolean
  poseTrackingEnabled: boolean
  handTrackingEnabled: boolean

  backgroundType: BackgroundType
  backgroundColor: string
  backgroundImageUrl?: string

  cameraFollow: CameraFollow
  setCameraFollow: (mode: CameraFollow) => void
  cameraFraming: CameraFraming | null

  drawingFps: number | null

  panelVisible: boolean

  /** IndexedDB ID of the VRM that page.tsx loads on startup. */
  lastVrmId: number | null

  setFaceTrackingEnabled: (enabled: boolean) => void
  setPoseTrackingEnabled: (enabled: boolean) => void
  setHandTrackingEnabled: (enabled: boolean) => void

  setBackgroundType: (type: BackgroundType) => void
  setBackgroundColor: (color: string) => void
  setBackgroundImageUrl: (url: string | undefined) => void

  setCameraFraming: (framing: CameraFraming | null) => void

  setDrawingFps: (fps: number | null) => void

  setPanelVisible: (visible: boolean) => void
  togglePanel: () => void

  setLastVrmId: (id: number | null) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist<SettingsState, [], [], Partial<SettingsState>>(
    (set) => ({
      ...restoreControls(sliderControls),
      setSlider: (key, value) => set({ [key]: value }),

      faceTrackingEnabled: true,
      poseTrackingEnabled: true,
      handTrackingEnabled: false,

      backgroundType: 'solid',
      backgroundColor: '#1a1a2e',
      backgroundImageUrl: undefined,

      cameraFollow: DEFAULT_CAMERA_FOLLOW,
      setCameraFollow: (cameraFollow) => set({ cameraFollow }),
      cameraFraming: null,

      drawingFps: null,

      panelVisible: true,

      lastVrmId: null,

      setFaceTrackingEnabled: (faceTrackingEnabled) => set({ faceTrackingEnabled }),
      setPoseTrackingEnabled: (poseTrackingEnabled) => set({ poseTrackingEnabled }),
      setHandTrackingEnabled: (handTrackingEnabled) => set({ handTrackingEnabled }),

      setBackgroundType: (backgroundType) => set({ backgroundType }),
      setBackgroundColor: (backgroundColor) => set({ backgroundColor }),
      setBackgroundImageUrl: (backgroundImageUrl) => set({ backgroundImageUrl }),

      setCameraFraming: (cameraFraming) => set({ cameraFraming }),

      setDrawingFps: (drawingFps) => set({ drawingFps }),

      setPanelVisible: (panelVisible) => set({ panelVisible }),
      togglePanel: () => set((state) => ({ panelVisible: !state.panelVisible })),

      setLastVrmId: (lastVrmId) => set({ lastVrmId }),
    }),
    // The default localStorage storage is synchronous, so the store hydrates
    // when this module loads, before the first client render.
    {
      name: 'animovi-settings',
      version: 2,
      migrate: (state, version) => {
        if (version >= 2) return state as Partial<SettingsState>
        const { cameraY, cameraZ, cameraAutoFrame, ...rest } = state as Record<string, unknown>
        if (rest.drawingFps === 60) rest.drawingFps = null
        if (rest.smoothing === 0.5) rest.smoothing = smoothingControl.initial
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
          ...restoreControls(sliderControls, saved),
          drawingFps: validSliderValue(drawingCap, saved?.drawingFps) ? saved.drawingFps : null,
          cameraFollow: saved?.cameraFollow && cameraFollowModes.includes(saved.cameraFollow)
            ? saved.cameraFollow : DEFAULT_CAMERA_FOLLOW,
          cameraFraming: validFraming(saved?.cameraFraming) ? saved.cameraFraming : null,
          backgroundImageUrl: current.backgroundImageUrl,
        }
      },
    }
  )
)
