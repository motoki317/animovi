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
  faceTrackingEnabled: boolean
  poseTrackingEnabled: boolean
  handTrackingEnabled: boolean

  backgroundType: BackgroundType
  backgroundColor: string

  cameraFollow: CameraFollow
  cameraFraming: CameraFraming | null

  drawingFps: number | null

  panelVisible: boolean

  /** IndexedDB ID of the VRM that page.tsx loads on startup. */
  lastVrmId: number | null
}

export const useSettingsStore = create<SettingsState>()(
  persist<SettingsState, [], [], Partial<SettingsState>>(
    () => ({
      ...restoreControls(sliderControls),

      faceTrackingEnabled: true,
      poseTrackingEnabled: true,
      handTrackingEnabled: true,

      backgroundType: 'solid',
      backgroundColor: '#1a1a2e',

      cameraFollow: DEFAULT_CAMERA_FOLLOW,
      cameraFraming: null,

      drawingFps: null,

      panelVisible: true,

      lastVrmId: null,
    }),
    // The default localStorage storage is synchronous, so the store hydrates
    // when this module loads, before the first client render.
    {
      name: 'animovi-settings',
      version: 2,
      migrate: (state, version) => {
        const saved = state as Partial<SettingsState>
        if (version < 2) {
          if (saved.drawingFps === 60) saved.drawingFps = null
          if (saved.smoothing === 0.5) saved.smoothing = smoothingControl.initial
        }
        return saved
      },
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<SettingsState>
        return {
          ...current,
          ...saved,
          ...restoreControls(sliderControls, saved),
          drawingFps: validSliderValue(drawingCap, saved.drawingFps) ? saved.drawingFps : null,
          cameraFollow: saved.cameraFollow && cameraFollowModes.includes(saved.cameraFollow)
            ? saved.cameraFollow : DEFAULT_CAMERA_FOLLOW,
          cameraFraming: validFraming(saved.cameraFraming) ? saved.cameraFraming : null,
        }
      },
    }
  )
)
