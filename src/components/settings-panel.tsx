'use client'

import { useEffect, useRef, useState } from 'react'
import { drawingCap, smoothingControl, trackingRate } from '../lib/tracking-controls'
import { followControls } from '../lib/camera/follow-controls'
import { DEFAULT_FRAMING, MIN_DISTANCE } from '../lib/camera/framing'
import { lightingControls } from '../lib/lighting'
import { BackgroundSettings } from './background-settings'
import { SettingsSlider } from './settings-slider'
import { useSettingsStore } from '../stores/settings-store'
import { useTrackingStore } from '../stores/tracking-store'
import type { useBackgroundImage } from '../hooks/use-background-image'
import type { ExpressionRouter } from '../lib/avatar/expression-router'
import type { VRMMeta } from '../lib/vrm/vrm-storage'
import type { AvatarSceneHandle } from './avatar-scene'

interface AvatarSectionProps {
  capabilities?: ExpressionRouter['capabilities']
  /** Disables the import button and the gallery. */
  vrmLoading: boolean
  saveError?: string
  storedVRMs: VRMMeta[]
  onVRMImport: (file: File) => void
  onVRMSelect: (id: number) => void
  onVRMDelete: (id: number) => void
}

interface CameraSectionProps {
  cameraReady: boolean
  onCameraEdit: AvatarSceneHandle['editCamera']
  onCameraReset: () => void
  onRecenter: () => void
}

export interface SettingsPanelProps extends AvatarSectionProps, CameraSectionProps {
  background: ReturnType<typeof useBackgroundImage>
}

const setSettings = useSettingsStore.setState

const trackingToggles = [
  { key: 'faceTrackingEnabled', label: 'Face Tracking' },
  { key: 'poseTrackingEnabled', label: 'Pose Tracking' },
  { key: 'handTrackingEnabled', label: 'Hand Tracking' },
] as const

// An overlay, not a flex sibling, so the avatar stays centered in the full window.
export function SettingsPanel({ background, ...props }: SettingsPanelProps) {
  const backgroundType = useSettingsStore((s) => s.backgroundType)
  const debugEnabled = useTrackingStore((s) => s.debugEnabled)
  const setDebugEnabled = useTrackingStore((s) => s.setDebugEnabled)

  return (
    <aside
      style={{
        position: 'absolute',
        right: 0,
        top: 0,
        bottom: 0,
        width: '300px',
        background: '#1a1a1a',
        borderLeft: '1px solid #333',
        overflowY: 'auto',
        zIndex: 10,
      }}
    >
      <div className="settings-panel" style={{ padding: '1rem' }}>
        <h3>Settings</h3>
        <AvatarSection {...props} />
        <TrackingSection />
      </div>

      <CameraSection {...props} />

      <div style={{ padding: '1rem', borderBottom: '1px solid #444' }}>
        <h4 style={{ marginTop: 0, marginBottom: '0.5rem' }}>Lighting</h4>
        {lightingControls.map((control) => <SettingsSlider key={control.key} control={control} />)}
      </div>

      <div style={{ padding: '1rem' }}>
        <h4 style={{ marginTop: 0, marginBottom: '0.5rem' }}>Background</h4>
        <BackgroundSettings imageUrl={background.url} onImageUpload={background.upload} />
        {backgroundType === 'image' && background.error && <p role="alert">{background.error}</p>}
      </div>

      <div style={{ padding: '1rem', borderTop: '1px solid #444', display: 'flex', gap: '0.5rem' }}>
        <button onClick={() => setSettings({ panelVisible: false })} style={{ flex: 1, padding: '0.5rem', cursor: 'pointer' }}>
          Hide panel (P)
        </button>
        <button aria-pressed={debugEnabled} onClick={() => setDebugEnabled(!debugEnabled)}
          style={{ flex: 1, padding: '0.5rem', cursor: 'pointer', background: debugEnabled ? '#93c5fd' : undefined }}>
          Debug (D)
        </button>
      </div>
    </aside>
  )
}

function AvatarSection({ capabilities, vrmLoading, saveError, storedVRMs, onVRMImport, onVRMSelect, onVRMDelete }: AvatarSectionProps) {
  const activeVrmId = useSettingsStore((s) => s.lastVrmId)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) onVRMImport(file)
    // Clear the input so that choosing the same file again fires a change event.
    e.target.value = ''
  }

  return (
    <div style={{ marginBottom: '1.5rem', paddingBottom: '1rem', borderBottom: '1px solid #444' }}>
      <h4 style={{ marginTop: 0, marginBottom: '0.5rem' }}>Avatar</h4>
      {capabilities && <p>{[
        `Perfect Sync ${capabilities.perfectSync}`,
        capabilities.presetBlink && 'preset blink',
        capabilities.presetMouth && 'preset mouth',
        capabilities.smilingBlink && 'smiling blink',
        capabilities.gaze === 'none' ? 'no gaze' : `${capabilities.gaze} gaze`,
      ].filter(Boolean).join(' · ')}</p>}
      <input
        ref={fileInputRef}
        type="file"
        accept=".vrm,.glb"
        onChange={handleFileChange}
        style={{ display: 'none' }}
        data-testid="vrm-file-input"
      />
      <button
        onClick={() => fileInputRef.current?.click()}
        disabled={vrmLoading}
        style={{
          width: '100%',
          padding: '0.5rem 1rem',
          cursor: vrmLoading ? 'not-allowed' : 'pointer',
          opacity: vrmLoading ? 0.6 : 1,
        }}
        data-testid="import-vrm-button"
      >
        {vrmLoading ? 'Loading...' : 'Import VRM'}
      </button>
      <p style={{ fontSize: '0.75rem', color: '#888', marginTop: '0.5rem' }}>
        Supports .vrm and .glb files
      </p>
      {saveError && <p role="alert">{saveError}</p>}

      {storedVRMs.length > 0 && (
        <div
          data-testid="vrm-gallery"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '0.5rem',
            marginTop: '0.75rem',
          }}
        >
          {storedVRMs.map((vrm) => (
            <div
              key={vrm.id}
              data-testid={`vrm-gallery-item-${vrm.id}`}
              style={{
                position: 'relative',
                border: activeVrmId === vrm.id ? '2px solid #4fc3f7' : '2px solid #444',
                borderRadius: '4px',
                overflow: 'hidden',
                opacity: vrmLoading ? 0.6 : 1,
              }}
            >
              <button
                aria-pressed={activeVrmId === vrm.id}
                disabled={vrmLoading}
                onClick={() => onVRMSelect(vrm.id)}
                title={vrm.name}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: 0,
                  border: 'none',
                  background: 'none',
                  color: 'inherit',
                  font: 'inherit',
                  outlineOffset: -2,
                  cursor: vrmLoading ? 'not-allowed' : 'pointer',
                }}
              >
                {vrm.thumbnail instanceof Blob && vrm.thumbnail.size > 0 ? (
                  <Thumbnail blob={vrm.thumbnail} />
                ) : (
                  <div
                    aria-hidden
                    style={{
                      width: '100%',
                      aspectRatio: '1',
                      background: '#333',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.5rem',
                    }}
                  >
                    ?
                  </div>
                )}
                <div
                  style={{
                    fontSize: '0.6rem',
                    padding: '2px 4px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    textAlign: 'center',
                  }}
                >
                  {vrm.name}
                </div>
              </button>
              <button
                data-testid={`vrm-delete-${vrm.id}`}
                disabled={vrmLoading}
                aria-label={`Delete ${vrm.name}`}
                onClick={() => onVRMDelete(vrm.id)}
                style={{
                  position: 'absolute',
                  top: '2px',
                  right: '2px',
                  width: '18px',
                  height: '18px',
                  border: 'none',
                  borderRadius: '50%',
                  background: 'rgba(0,0,0,0.6)',
                  color: '#fff',
                  fontSize: '0.7rem',
                  cursor: vrmLoading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                  lineHeight: 1,
                }}
                title="Delete"
              >
                X
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function TrackingSection() {
  const settings = useSettingsStore()

  return (
    <>
      <div style={{ marginBottom: '1rem' }}>
        <SettingsSlider control={smoothingControl} />
      </div>

      {trackingToggles.map(({ key, label }) => (
        <div key={key} style={{ marginBottom: '0.5rem' }}>
          <label>
            <input
              type="checkbox"
              checked={settings[key]}
              onChange={(e) => setSettings({ [key]: e.target.checked })}
            />
            {' '}{label}
          </label>
        </div>
      ))}

      <div style={{ marginBottom: '1rem', marginTop: '1rem' }}>
        <SettingsSlider control={trackingRate} />
      </div>

      <div style={{ marginBottom: '1rem' }}>
        <label>
          <input
            type="checkbox"
            checked={settings.drawingFps === null}
            onChange={(e) => setSettings({ drawingFps: e.target.checked ? null : drawingCap.initial })}
          />
          {' '}Match display refresh rate
        </label>
        <SettingsSlider control={drawingCap} />
      </div>
    </>
  )
}

function CameraSection({ cameraReady, onCameraEdit, onCameraReset, onRecenter }: CameraSectionProps) {
  const framing = useSettingsStore((s) => s.cameraFraming) ?? DEFAULT_FRAMING
  const cameraFollow = useSettingsStore((s) => s.cameraFollow)

  return (
    <div style={{ padding: '0 1rem 1rem', borderBottom: '1px solid #444' }}>
      <h4 style={{ marginTop: 0, marginBottom: '0.5rem' }}>Camera</h4>

      <label style={{ display: 'block', marginBottom: '0.5rem' }}>
        Height: {framing.offset[1].toFixed(2)}
        <input
          type="range"
          disabled={!cameraReady}
          min="-1.5"
          max="0.5"
          step="0.05"
          value={framing.offset[1]}
          onChange={(e) => onCameraEdit('height', parseFloat(e.target.value))}
          style={{ display: 'block', width: '100%' }}
        />
      </label>

      <label style={{ display: 'block', marginBottom: '0.5rem' }}>
        Distance: {framing.distance.toFixed(2)}
        <input
          type="range"
          disabled={!cameraReady}
          min={MIN_DISTANCE}
          max="6"
          step="0.1"
          value={framing.distance}
          onChange={(e) => onCameraEdit('distance', parseFloat(e.target.value))}
          style={{ display: 'block', width: '100%' }}
        />
      </label>

      <label style={{ display: 'block' }}>
        <input type="checkbox" checked={cameraFollow !== 'off'} onChange={(e) => setSettings({ cameraFollow: e.target.checked ? 'position' : 'off' })} /> Follow position
      </label>
      <label style={{ display: 'block' }}>
        <input type="checkbox" disabled={cameraFollow === 'off'} checked={cameraFollow === 'position-and-angle'} onChange={(e) => setSettings({ cameraFollow: e.target.checked ? 'position-and-angle' : 'position' })} /> Moving camera
      </label>
      {followControls.map((control) => (
        <SettingsSlider key={control.key} control={control}
          disabled={control.key === 'angleSmoothing' ? cameraFollow !== 'position-and-angle' : cameraFollow === 'off'} />
      ))}
      <button onClick={onRecenter}>Recenter (R)</button>
      <button disabled={!cameraReady} onClick={onCameraReset}>Reset view</button>
    </div>
  )
}

function Thumbnail({ blob }: { blob: Blob }) {
  // An object URL created during render leaks once per render. The effect revokes each URL.
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [blob])

  return (
    <img
      src={src}
      alt=""
      style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }}
    />
  )
}
