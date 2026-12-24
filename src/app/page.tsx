'use client'

import { useEffect, useCallback, useRef, useState } from 'react'
import { AvatarScene, type AvatarSceneHandle } from '../components/avatar-scene'
import { SettingsPanel } from '../components/settings-panel'
import { DebugView } from '../components/debug-view'
import { useBackgroundImage } from '../hooks/use-background-image'
import { useCamera } from '../hooks/use-camera'
import { useVRMLoader } from '../hooks/use-vrm-loader'
import { useVRMTracking } from '../hooks/use-vrm-tracking'
import { useSettingsStore } from '../stores/settings-store'
import { useTrackingStore } from '../stores/tracking-store'
import { missingBrowserFeatures } from '../lib/compat/browser-support'
import { listVRMs, deleteVRM as deleteVRMFromDB, updateThumbnail } from '../lib/vrm/vrm-storage'
import type { VRMMeta } from '../lib/vrm/vrm-storage'

const nonTextInputTypes = new Set([
  'button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit',
])

function HomePageContent() {
  const {
    vrm,
    loading: vrmLoading,
    error: vrmError,
    saveError,
    loadFromFile,
    loadFromStorage,
    lastSavedId,
  } = useVRMLoader()
  const settings = useSettingsStore()
  const [storedVRMs, setStoredVRMs] = useState<VRMMeta[]>([])
  const thumbnailSavedIdRef = useRef<number | null>(null)
  const avatarSceneRef = useRef<AvatarSceneHandle>(null)
  const [cameraReady, setCameraReady] = useState(false)
  const background = useBackgroundImage()
  const { stream, error: cameraError } = useCamera()
  const debugEnabled = useTrackingStore((s) => s.debugEnabled)
  const setDebugEnabled = useTrackingStore((s) => s.setDebugEnabled)
  const followReadout = useRef<HTMLOutputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  // `?footage=<url>` replaces the camera with a looping video, so every CPU and GPU A/B
  // run sees the same input.
  const footage = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('footage')
  const source = footage || stream
  const captureError = footage ? null : cameraError
  useEffect(() => {
    if (!videoRef.current) return
    if (typeof source === 'string') {
      const v = videoRef.current
      v.srcObject = null
      v.src = source === '1' ? '/__perf_footage.webm' : source
      v.loop = true
      v.muted = true
      v.play().catch(() => {})
      return
    }
    if (source) {
      videoRef.current.srcObject = source
      // The browser can block autoplay.
      videoRef.current.play().catch(() => {})
    }
  }, [source])

  const { follower, tickTracking, updateAvatar, capabilities, isInitializing, isWaitingForVideo, error: trackingError } = useVRMTracking({
    vrm,
    vrmLoading,
    videoRef,
    source,
    captureFailed: Boolean(captureError),
    enabled: settings.faceTrackingEnabled || settings.poseTrackingEnabled || settings.handTrackingEnabled,
    smoothing: settings.smoothing,
    targetFps: settings.trackingFps,
    faceTracking: settings.faceTrackingEnabled,
    poseTracking: settings.poseTrackingEnabled,
    handTracking: settings.handTrackingEnabled,
  })

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Leave browser shortcuts such as Cmd+P (print) and Ctrl+D (bookmark) alone.
      if (e.metaKey || e.ctrlKey || e.altKey) return

      const { target } = e
      if (target instanceof HTMLInputElement && !nonTextInputTypes.has(target.type)) return
      if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return
      if (target instanceof HTMLElement && target.isContentEditable) return

      const key = e.key.toLowerCase()
      if (key === 'p') useSettingsStore.setState(({ panelVisible }) => ({ panelVisible: !panelVisible }))
      if (key === 'd') setDebugEnabled(!debugEnabled)
      if (key === 'r') follower.recenter()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [follower, debugEnabled, setDebugEnabled])

  const refreshStoredVRMs = useCallback(() => {
    listVRMs()
      .then(setStoredVRMs)
      .catch(console.warn)
  }, [])

  useEffect(() => {
    const { lastVrmId } = useSettingsStore.getState()
    if (lastVrmId != null) {
      loadFromStorage(lastVrmId).catch((error) => {
        console.warn('Could not load the last VRM:', error)
        // The stored VRM is missing or unreadable. Forget it so that later starts skip it.
        useSettingsStore.setState({ lastVrmId: null })
      })
    }
    refreshStoredVRMs()
  }, [loadFromStorage, refreshStoredVRMs])

  useEffect(() => {
    if (lastSavedId != null) {
      useSettingsStore.setState({ lastVrmId: lastSavedId })
      refreshStoredVRMs()
    }
  }, [lastSavedId, refreshStoredVRMs])

  // Key the capture on lastSavedId, not on vrm. A file import shows the new VRM
  // before its save assigns an ID, so `lastSavedId` still names the previous VRM then.
  useEffect(() => {
    if (!vrm || lastSavedId == null || thumbnailSavedIdRef.current === lastSavedId) return
    thumbnailSavedIdRef.current = lastSavedId
    // AvatarScene's effects run before this one, so its scene already holds `vrm`.
    avatarSceneRef.current?.captureThumbnail()
      .then((blob) => updateThumbnail(lastSavedId, blob))
      .then(refreshStoredVRMs)
      .catch(console.warn)
  }, [vrm, lastSavedId, refreshStoredVRMs])

  const handleVRMImport = (file: File) => {
    // The page renders the loader's error in its role="alert" element.
    loadFromFile(file).catch(console.warn)
  }

  const handleVRMSelect = (id: number) => {
    loadFromStorage(id)
      .then(() => useSettingsStore.setState({ lastVrmId: id }))
      .catch(console.warn)
  }

  const handleVRMDelete = (id: number) => {
    deleteVRMFromDB(id)
      .then(() => {
        if (settings.lastVrmId === id) useSettingsStore.setState({ lastVrmId: null })
        refreshStoredVRMs()
      })
      .catch(console.warn)
  }

  return (
    <main style={{ height: '100vh', width: '100vw', position: 'relative', overflow: 'hidden' }}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: 'none',
        }}
      />

      <div style={{ position: 'absolute', inset: 0 }}>
        <AvatarScene
          tickTracking={tickTracking}
          updateAvatar={updateAvatar}
          onFollow={debugEnabled ? ({ k, x, y, azimuth, elevation, confidence }, position) => {
            if (!followReadout.current) return
            const ready = follower.ready && (settings.cameraFollow !== 'position-and-angle' || follower.angleReady)
            const mode = ready || settings.cameraFollow === 'off' ? settings.cameraFollow : 'calibrating'
            const time = footage ? ` · video ${videoRef.current?.currentTime.toFixed(2)} s` : ''
            followReadout.current.value = `Follow: ${mode} · dolly ${k.toFixed(3)} · pan (${x.toFixed(3)}, ${y.toFixed(3)})${time} · az ${(azimuth * 180 / Math.PI).toFixed(1)}° · el ${(elevation * 180 / Math.PI).toFixed(1)}° · confidence ${confidence.toFixed(2)} · camera (${position.toArray().map(n => n.toFixed(5)).join(', ')})`
          } : undefined}
          ref={avatarSceneRef}
          vrm={vrm}
          backgroundType={settings.backgroundType}
          backgroundColor={settings.backgroundColor}
          backgroundImageUrl={background.url}
          onCameraReady={setCameraReady}
          drawingFps={settings.drawingFps}
          measureGpu={debugEnabled}
        />
      </div>

      {settings.panelVisible && (
        <SettingsPanel
          capabilities={capabilities}
          vrmLoading={vrmLoading}
          saveError={saveError}
          storedVRMs={storedVRMs}
          onVRMImport={handleVRMImport}
          onVRMSelect={handleVRMSelect}
          onVRMDelete={handleVRMDelete}
          cameraReady={cameraReady}
          onCameraEdit={(field, value) => avatarSceneRef.current?.editCamera(field, value)}
          onCameraReset={() => avatarSceneRef.current?.resetView()}
          onRecenter={() => follower.recenter()}
          background={background}
        />
      )}

      {!settings.panelVisible && (
        <div
          onMouseEnter={() => useSettingsStore.setState({ panelVisible: true })}
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: '20px',
            height: '100%',
            cursor: 'pointer',
            background: 'linear-gradient(to right, transparent, rgba(255,255,255,0.1))',
            zIndex: 10,
          }}
          title="Show settings panel"
        />
      )}

      {debugEnabled && <DebugView vrm={vrm} followReadout={followReadout} />}

      {(captureError || isInitializing || isWaitingForVideo || trackingError) && (
        <div
          role={captureError ? 'alert' : undefined}
          style={{
            position: 'absolute',
            bottom: 10,
            left: 10,
            maxWidth: captureError ? 'min(34rem, calc(100% - 20px))' : undefined,
            boxSizing: 'border-box',
            padding: '0.5rem 1rem',
            background: captureError ? '#991b1b' : trackingError ? 'rgba(255, 0, 0, 0.8)' : 'rgba(0, 0, 0, 0.7)',
            color: 'white',
            borderRadius: 4,
            fontSize: '0.875rem',
            zIndex: captureError ? 11 : 5,
            pointerEvents: 'none',
          }}
        >
          {captureError && (
            <>
              <div>Camera error: {captureError.message}</div>
              <div>Check your browser's camera permissions and make sure the camera is connected and available, then reload the page.</div>
            </>
          )}
          {!captureError && isInitializing && 'Initializing tracking...'}
          {!captureError && isWaitingForVideo && 'Waiting for camera...'}
          {trackingError && <div>{`Tracking error: ${trackingError.message}`}</div>}
        </div>
      )}

      {vrmError && (
        <div
          role="alert"
          style={{
            position: 'absolute',
            top: 10,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '0.5rem 1rem',
            background: 'rgba(255, 0, 0, 0.8)',
            color: 'white',
            borderRadius: 4,
            fontSize: '0.875rem',
            zIndex: 5,
          }}
        >
          {`VRM load error: ${vrmError.message}`}
        </div>
      )}
    </main>
  )
}

export default function HomePage() {
  // Check support after mount. The server has no browser APIs, so a check during
  // render puts "Browser Not Supported" in the server HTML and breaks hydration.
  const [missingFeatures, setMissingFeatures] = useState<string[] | null>(null)
  useEffect(() => {
    setMissingFeatures(missingBrowserFeatures())
  }, [])

  if (!missingFeatures) return null

  if (missingFeatures.length > 0) {
    return (
      <main style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1a1a2e', color: '#fff', fontFamily: 'sans-serif' }}>
        <div style={{ textAlign: 'center', maxWidth: '500px', padding: '2rem' }}>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Browser Not Supported</h1>
          <p style={{ color: '#aaa', marginBottom: '1rem' }}>
            Animovi requires the following features that your browser does not support:
          </p>
          <ul style={{ textAlign: 'left', color: '#f87171', listStyle: 'none', padding: 0 }}>
            {missingFeatures.map((feature) => (
              <li key={feature} style={{ marginBottom: '0.5rem' }}>
                {feature}
              </li>
            ))}
          </ul>
          <p style={{ color: '#888', marginTop: '1.5rem', fontSize: '0.875rem' }}>
            Please use a recent version of Chrome, Edge, or Firefox.
          </p>
        </div>
      </main>
    )
  }

  return <HomePageContent />
}
