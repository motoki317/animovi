'use client'

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import * as THREE from 'three'
import { BASE_VIEW, type FollowState } from '../lib/camera/viewpoint-follower'
import { createAmbientOcclusion } from '../lib/ambient-occlusion'
import { drawingCap } from '../lib/tracking-controls'
import { lightIntensity } from '../lib/lighting'
import type { OnCamera } from '../lib/engine/engine'
import type { UseVRMTrackingResult } from '../hooks/use-vrm-tracking'
import { CameraRig } from '../lib/camera/camera-rig'
import { avatarMetrics } from '../lib/avatar/avatar-metrics'
import { useSettingsStore, type BackgroundType } from '../stores/settings-store'
import { VRMUtils } from '@pixiv/three-vrm'
import type { VRM } from '@pixiv/three-vrm'
import { FramePacer } from '../lib/perf/frame-pacing'
import { frameOutcomes, gpuProfiler, renderProfiler } from '../lib/perf/profiler-instances'
import { createGpuTimer, type GpuTimer } from '../lib/perf/gpu-timer'
import { captureThumbnail } from '../lib/vrm/vrm-thumbnail'

type GpuIssue = 'lost' | 'stalled' | 'degraded' | null

// Recovery controls must stay above the debug panel even in a narrow window.
const GPU_NOTICE_LAYER = 10000

interface ThumbnailRequest {
  encoding: boolean
  resolve: (blob: Blob) => void
  reject: (error: unknown) => void
}

export interface AvatarSceneHandle {
  /** Draws a frame and encodes it as a JPEG thumbnail. */
  captureThumbnail: () => Promise<Blob>
  editCamera: (field: 'height' | 'distance', value: number) => void
  resetView: () => void
}

interface AvatarSceneProps {
  onFollow?: (state: Readonly<FollowState>, position: THREE.Vector3) => void
  tickTracking?: UseVRMTrackingResult['tickTracking']
  updateAvatar?: UseVRMTrackingResult['updateAvatar']
  vrm?: VRM | null
  backgroundType?: BackgroundType
  backgroundColor?: string
  /** Shown behind the canvas when backgroundType is 'image'. Without it, the solid color shows. */
  backgroundImageUrl?: string
  onCameraReady?: (ready: boolean) => void
  drawingFps?: number | null
  /** Times the render stage on the GPU, which costs a query per frame. */
  measureGpu?: boolean
  ref?: Ref<AvatarSceneHandle>
}

export function AvatarScene({
  vrm,
  tickTracking,
  updateAvatar,
  onFollow,
  backgroundType = 'solid',
  backgroundColor = '#1a1a2e',
  backgroundImageUrl,
  onCameraReady,
  drawingFps = null,
  measureGpu = false,
  ref,
}: AvatarSceneProps) {
  const [gpuIssue, setGpuIssue] = useState<GpuIssue>(null)
  const thumbnailRef = useRef<ThumbnailRequest | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const aimSunRef = useRef<((avatar?: THREE.Object3D) => void) | null>(null)
  const rigRef = useRef<CameraRig | null>(null)

  // The render loop starts once on mount, so it reads changing props through refs.
  const vrmRef = useRef<VRM | null>(null)
  vrmRef.current = vrm ?? null
  const tickTrackingRef = useRef(tickTracking)
  tickTrackingRef.current = tickTracking
  const updateAvatarRef = useRef(updateAvatar)
  updateAvatarRef.current = updateAvatar
  const followRef = useRef(onFollow)
  followRef.current = onFollow
  const drawingFpsRef = useRef(drawingFps)
  drawingFpsRef.current = drawingFps
  const measureGpuRef = useRef(measureGpu)
  measureGpuRef.current = measureGpu

  useEffect(() => {
    if (!containerRef.current) return

    const scene = new THREE.Scene()
    sceneRef.current = scene

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      // Alpha is fixed when the context is created. Enable it now so that the
      // background can switch to transparent or to an image later.
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.setSize(containerRef.current.clientWidth, containerRef.current.clientHeight)
    // Cap at 2x to limit the fill rate on high-DPI displays.
    const pixelRatio = () => Math.min(window.devicePixelRatio, 2)
    renderer.setPixelRatio(pixelRatio())
    containerRef.current.appendChild(renderer.domElement)
    rendererRef.current = renderer

    const canvas = renderer.domElement
    const gl = renderer.getContext() as WebGL2RenderingContext
    let gpuTimer: GpuTimer | null | undefined
    let occlusion: ReturnType<typeof createAmbientOcclusion> | undefined
    let fence: WebGLSync | null = null
    let issue: GpuIssue = null
    function reportIssue(next: GpuIssue) {
      issue = next
      setGpuIssue(next)
    }
    const handleContextLost = (event: Event) => {
      // Without preventDefault(), the browser never restores the context.
      event.preventDefault()
      reportIssue('lost')
      fence = null
      gpuProfiler.reset()
      gpuTimer = undefined
      occlusion?.dispose()
      occlusion = undefined
      console.warn('[AvatarScene] WebGL context lost')
    }
    const handleContextRestored = () => {
      reportIssue(null)
      console.info('[AvatarScene] WebGL context restored')
    }
    canvas.addEventListener('webglcontextlost', handleContextLost)
    canvas.addEventListener('webglcontextrestored', handleContextRestored)

    const directionalLight = new THREE.DirectionalLight(0xffffff)
    renderer.shadowMap.enabled = true
    const shadow = directionalLight.shadow
    shadow.mapSize.set(2048, 2048)
    // Zero biases striped the bangs in close-ups; −0.0005 and 0.02 nearly erased the bangs' shadow on the nose.
    shadow.bias = -0.0001
    shadow.normalBias = 0.002
    scene.add(directionalLight, directionalLight.target)
    let sunDistance = 1

    const ambientLight = new THREE.AmbientLight(0xffffff)
    scene.add(ambientLight)
    const applyLighting = ({ light, ambient, sunYaw, sunPitch, shadows }: ReturnType<typeof useSettingsStore.getState>) => {
      directionalLight.position.setFromSphericalCoords(sunDistance,
        THREE.MathUtils.degToRad(90 - sunPitch), THREE.MathUtils.degToRad(sunYaw),
      ).add(directionalLight.target.position)
      directionalLight.intensity = lightIntensity(light)
      directionalLight.castShadow = shadows > 0
      shadow.intensity = shadows
      ambientLight.intensity = lightIntensity(ambient)
    }
    aimSunRef.current = (avatar) => {
      const bounds = new THREE.Box3()
      if (avatar) bounds.setFromObject(avatar)
      bounds.getCenter(directionalLight.target.position)
      sunDistance = bounds.getSize(new THREE.Vector3()).length() || 1
      // A sphere around the bounds leaves room for motion without refitting as the sun turns.
      const radius = sunDistance * 0.55
      Object.assign(shadow.camera, {
        left: -radius, right: radius, top: radius, bottom: -radius,
        near: sunDistance - radius, far: sunDistance + radius,
      })
      shadow.camera.updateProjectionMatrix()
      applyLighting(useSettingsStore.getState())
    }
    const unsubscribeLighting = useSettingsStore.subscribe(applyLighting)

    const container = containerRef.current
    const rig = new CameraRig(canvas,
      () => useSettingsStore.getState().cameraFraming,
      (cameraFraming) => useSettingsStore.setState({ cameraFraming }),
      (f) => {
        if (f) container.dataset.cameraFraming = JSON.stringify(f)
        else delete container.dataset.cameraFraming
      })
    rigRef.current = rig
    rig.resize(container.clientWidth / container.clientHeight)

    const timer = new THREE.Timer()
    frameOutcomes.reset()
    renderProfiler.reset()
    gpuProfiler.reset()
    const drawPacer = new FramePacer()
    const recordGpu = (ms: number) => gpuProfiler.record('render', ms)
    const onCamera: OnCamera = (pose, follow) => {
      rig.applyPose(pose)
      followRef.current?.(follow, rig.camera.position)
      renderProfiler.end('controls')
      renderProfiler.begin('driver')
    }

    let resizePending = false
    function handleResize() {
      resizePending = true
    }
    window.addEventListener('resize', handleResize)

    function blockedByGpu(timestamp: number) {
      if (issue === 'lost' || gl.isContextLost()) return 'lost'
      if (fence) {
        const status = gl.clientWaitSync(fence, 0, 0)
        if (status === gl.TIMEOUT_EXPIRED) {
          // Give shader compilation on a fresh import time to finish before offering a reload.
          if (timestamp - drawPacer.lastTime >= 2000 && issue !== 'stalled') reportIssue('stalled')
          return 'fence'
        }
        gl.deleteSync(fence)
        fence = null
        if (status === gl.WAIT_FAILED) reportIssue('degraded')
        else if (issue === 'stalled') reportIssue(null)
      }
    }

    function animate(timestamp: number) {
      animationId = requestAnimationFrame(animate)
      tickTrackingRef.current?.(timestamp)
      renderProfiler.markFrame(timestamp)
      const blocked = blockedByGpu(timestamp)
      if (blocked) return frameOutcomes.count(blocked, timestamp)
      const cap = issue === 'degraded' ? drawingCap.min : drawingFpsRef.current
      if (!drawPacer.admit(timestamp, cap)) return frameOutcomes.count('early', timestamp)

      if (resizePending) {
        resizePending = false
        const { clientWidth: width, clientHeight: height } = container
        rig.resize(width / height)
        // Browser zoom and a move to another display change the ratio.
        renderer.setPixelRatio(pixelRatio())
        renderer.setSize(width, height)
        occlusion?.resize(width, height)
      }

      try {
        const thumbnail = thumbnailRef.current
        // Snapshot the base camera before the normal draw so the thumbnail never reaches the compositor.
        if (thumbnail && !thumbnail.encoding) void drawThumbnail(thumbnail)
        draw(timestamp)
      } finally {
        // rAF flushes the commands, including any final AO pass, without an explicit flush.
        if (issue !== 'degraded') {
          fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
          if (!fence) reportIssue('degraded')
        }
      }
    }
    let animationId = requestAnimationFrame(animate)

    async function drawThumbnail(request: ThumbnailRequest) {
      request.encoding = true
      try {
        // The browser discards the drawing buffer after compositing, so read it in this task.
        renderer.render(scene, rig.base)
        request.resolve(await captureThumbnail(canvas))
      } catch (error) {
        request.reject(error)
      } finally {
        if (thumbnailRef.current === request) thumbnailRef.current = null
      }
    }

    function draw(timestamp: number) {
      renderProfiler.begin('frame')

      timer.update(timestamp)
      const deltaTime = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1)

      renderProfiler.begin('controls')
      rig.update()
      const now = performance.now()
      if (updateAvatarRef.current) updateAvatarRef.current(now, deltaTime, rig.cameraBase, onCamera)
      else onCamera(rig.base, BASE_VIEW)
      const camera = rig.camera
      renderProfiler.end('driver')

      renderProfiler.begin('vrm_update')
      if (vrmRef.current) {
        vrmRef.current.update(deltaTime)
      }
      renderProfiler.end('vrm_update')

      renderProfiler.begin('render')
      if (measureGpuRef.current) {
        if (gpuTimer === undefined) gpuTimer = createGpuTimer(gl)
        gpuTimer?.begin()
      } else if (gpuTimer !== undefined) {
        gpuTimer?.dispose()
        gpuTimer = undefined
        gpuProfiler.reset()
      }
      const { ao } = useSettingsStore.getState()
      if (ao > 0) {
        occlusion ??= createAmbientOcclusion(renderer, scene, camera)
        occlusion.render(ao, deltaTime)
      } else {
        occlusion?.dispose()
        occlusion = undefined
        renderer.render(scene, camera)
      }
      gpuTimer?.end()
      renderProfiler.end('render')
      gpuTimer?.poll(recordGpu)
      renderProfiler.end('frame')
      frameOutcomes.draw(now)
    }

    return () => {
      aimSunRef.current = null
      unsubscribeLighting()
      cancelAnimationFrame(animationId)
      if (fence) gl.deleteSync(fence)
      window.removeEventListener('resize', handleResize)
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)
      rig.dispose()
      rigRef.current = null
      occlusion?.dispose()
      gpuTimer?.dispose()
      shadow.dispose()
      renderer.dispose()
      // dispose() keeps the WebGL context until garbage collection, and Chrome
      // drops the oldest context when too many are alive.
      renderer.forceContextLoss()
      // React clears containerRef before this cleanup runs, so remove the canvas
      // through its own reference.
      canvas.remove()
    }
  }, [])

  // An image background is CSS on the container, so the canvas must stay transparent.
  const backgroundImage = backgroundType === 'image' && backgroundImageUrl ? backgroundImageUrl : undefined
  const canvasTransparent = backgroundType === 'transparent' || backgroundImage !== undefined

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.background = canvasTransparent ? null : new THREE.Color(backgroundColor)
    }
    rendererRef.current?.setClearColor(0x000000, canvasTransparent ? 0 : 1)
  }, [canvasTransparent, backgroundColor])

  function cancelThumbnail() {
    thumbnailRef.current?.reject(new Error('Thumbnail request cancelled'))
    thumbnailRef.current = null
  }
  useEffect(() => cancelThumbnail, [vrm])

  useImperativeHandle(ref, () => ({
    editCamera: (field, value) => rigRef.current?.edit(field, value),
    resetView: () => rigRef.current?.reset(),
    captureThumbnail: () => {
      if (!rigRef.current) return Promise.reject(new Error('The avatar scene is not mounted'))
      cancelThumbnail()
      return new Promise<Blob>((resolve, reject) => {
        thumbnailRef.current = { encoding: false, resolve, reject }
      })
    },
  }), [])

  useEffect(() => {
    if (!sceneRef.current) return

    if (vrm?.scene) {
      // VRM 0.x models face -Z and VRM 1.x models face +Z. The camera is on +Z, so
      // rotateVRM0 turns VRM 0.x models 180° to face it.
      VRMUtils.rotateVRM0(vrm)
      vrm.scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true
          object.receiveShadow = true
          // Three.js culls a skinned mesh by the bounds of its first pose, so an accessory vanishes near the edge of the view.
          object.frustumCulled = false
        }
      })
      sceneRef.current.add(vrm.scene)
    }
    aimSunRef.current?.(vrm?.scene)
    const metrics = vrm ? avatarMetrics(vrm) : null
    rigRef.current?.setMetrics(metrics)
    onCameraReady?.(!!metrics)

    return () => {
      if (vrm?.scene && sceneRef.current) {
        sceneRef.current.remove(vrm.scene)
      }
    }
  }, [vrm, onCameraReady])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: '400px' }}>
      <div
        ref={containerRef}
        data-testid="avatar-scene"
        style={{
          width: '100%',
          height: '100%',
          backgroundImage: backgroundImage ? `url("${backgroundImage}")` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      {gpuIssue === 'degraded' && (
        <div role="status" style={{
          position: 'absolute', bottom: 10, left: '50%', transform: 'translateX(-50%)',
          zIndex: GPU_NOTICE_LAYER, padding: 8, color: '#fff', background: '#333', pointerEvents: 'none',
        }}>
          GPU sync unavailable. Drawing at up to {drawingCap.min} FPS. Reload to retry.
        </div>
      )}
      {(gpuIssue === 'lost' || gpuIssue === 'stalled') && (
        <div
          role="alert"
          data-testid="context-lost-overlay"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.8)',
            color: '#fff',
            fontFamily: 'sans-serif',
            zIndex: GPU_NOTICE_LAYER,
          }}
        >
          <div style={{ textAlign: 'center' }}>
            <p style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>
              {gpuIssue === 'lost' ? 'WebGL context lost' : 'The GPU has not finished drawing.'}
            </p>
            {gpuIssue === 'lost'
              ? <p style={{ color: '#aaa', fontSize: '0.875rem' }}>Waiting for GPU to recover...</p>
              : <button onClick={() => window.location.reload()}>Reload page</button>}
          </div>
        </div>
      )}
    </div>
  )
}
