'use client'

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import * as THREE from 'three'
import { BASE_VIEW, type FollowState, type ViewpointFollower } from '../lib/camera/viewpoint-follower'
import { createAmbientOcclusion } from '../lib/ambient-occlusion'
import { lightIntensity } from '../lib/lighting'
import { CameraRig } from '../lib/camera/camera-rig'
import { avatarMetrics } from '../lib/avatar/avatar-metrics'
import { useSettingsStore } from '../stores/settings-store'
import { VRMUtils } from '@pixiv/three-vrm'
import type { VRM } from '@pixiv/three-vrm'
import type { BackgroundType } from './background-settings'
import { renderProfiler } from '../lib/perf/profiler-instances'
import type { RendererInfo } from './performance-overlay'
import { captureThumbnail } from '../lib/vrm/vrm-thumbnail'

export interface AvatarSceneHandle {
  /** Draws a frame and encodes it as a JPEG thumbnail. */
  captureThumbnail: () => Promise<Blob>
  editCamera: (field: 'height' | 'distance', value: number) => void
  resetView: () => void
}

interface AvatarSceneProps {
  follower?: ViewpointFollower
  onFollow?: (state: Readonly<FollowState>, position: THREE.Vector3) => void
  updateAvatar?: (now: number, dt: number, orbit: THREE.Quaternion) => void
  vrm?: VRM | null
  backgroundType?: BackgroundType
  backgroundColor?: string
  /** Shown behind the canvas when backgroundType is 'image'. Without it, the solid color shows. */
  backgroundImageUrl?: string
  onCameraReady?: (ready: boolean) => void
  drawingFps?: number
  onRendererInfo?: (info: RendererInfo) => void
  ref?: Ref<AvatarSceneHandle>
}

export function AvatarScene({
  vrm,
  updateAvatar,
  follower,
  onFollow,
  backgroundType = 'solid',
  backgroundColor = '#1a1a2e',
  backgroundImageUrl,
  onCameraReady,
  drawingFps = 60,
  onRendererInfo,
  ref,
}: AvatarSceneProps) {
  const [contextLost, setContextLost] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const aimSunRef = useRef<((avatar?: THREE.Object3D) => void) | null>(null)
  const rigRef = useRef<CameraRig | null>(null)

  // The render loop starts once on mount, so it reads changing props through refs.
  const vrmRef = useRef<VRM | null>(null)
  vrmRef.current = vrm ?? null
  const updateAvatarRef = useRef(updateAvatar)
  updateAvatarRef.current = updateAvatar
  const followRef = useRef({ follower, onFollow })
  followRef.current = { follower, onFollow }
  const drawingFpsRef = useRef(drawingFps)
  drawingFpsRef.current = drawingFps
  const onRendererInfoRef = useRef(onRendererInfo)
  onRendererInfoRef.current = onRendererInfo

  useEffect(() => {
    if (!containerRef.current) return

    // The background effect below sets the initial background.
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    containerRef.current.appendChild(renderer.domElement)
    rendererRef.current = renderer

    const canvas = renderer.domElement
    const handleContextLost = (event: Event) => {
      // Without preventDefault(), the browser never restores the context.
      event.preventDefault()
      setContextLost(true)
      console.warn('[AvatarScene] WebGL context lost')
    }
    const handleContextRestored = () => {
      setContextLost(false)
      console.info('[AvatarScene] WebGL context restored')
    }
    canvas.addEventListener('webglcontextlost', handleContextLost)
    canvas.addEventListener('webglcontextrestored', handleContextRestored)

    const directionalLight = new THREE.DirectionalLight(0xffffff)
    renderer.shadowMap.enabled = true
    const shadow = directionalLight.shadow
    shadow.mapSize.set(2048, 2048)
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
      (f) => useSettingsStore.getState().setCameraFraming(f),
      (f) => {
        if (f) container.dataset.cameraFraming = JSON.stringify(f)
        else delete container.dataset.cameraFraming
      })
    rigRef.current = rig
    rig.resize(container.clientWidth / container.clientHeight)

    let occlusion: ReturnType<typeof createAmbientOcclusion> | undefined
    const timer = new THREE.Timer()
    let animationId: number
    let lastFrameTime = 0
    let rendererInfoCounter = 0
    function animate(timestamp = 0) {
      animationId = requestAnimationFrame(animate)

      const frameInterval = 1000 / drawingFpsRef.current
      const elapsed = timestamp - lastFrameTime
      if (elapsed < frameInterval) {
        return
      }
      // Carry the remainder forward. Setting lastFrameTime = timestamp drops the
      // average rate below the target.
      lastFrameTime = timestamp - (elapsed % frameInterval)

      renderProfiler.markFrame()

      timer.update(timestamp)
      const deltaTime = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1)

      renderProfiler.begin('controls')
      // Damping needs an update on every frame.
      rig.update()
      const now = performance.now()
      const settings = useSettingsStore.getState()
      const mode = settings.cameraFollow
      const state = followRef.current.follower?.update(now, deltaTime, mode === 'position-and-angle', settings)
      const follow = mode === 'off' ? BASE_VIEW : state ?? BASE_VIEW
      const { camera, C } = rig.compose(follow)
      followRef.current.onFollow?.(follow, camera.position)
      renderProfiler.end('controls')

      renderProfiler.begin('driver')
      updateAvatarRef.current?.(now, deltaTime, C)
      renderProfiler.end('driver')

      renderProfiler.begin('vrm_update')
      if (vrmRef.current) {
        vrmRef.current.update(deltaTime)
      }
      renderProfiler.end('vrm_update')

      renderProfiler.begin('render')
      const { ao } = useSettingsStore.getState()
      if (ao > 0) {
        occlusion ??= createAmbientOcclusion(renderer, scene, camera)
        occlusion.render(ao, deltaTime)
      } else {
        occlusion?.dispose()
        occlusion = undefined
        renderer.render(scene, camera)
      }
      renderProfiler.end('render')

      if (++rendererInfoCounter >= 60) {
        rendererInfoCounter = 0
        onRendererInfoRef.current?.({
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          textures: renderer.info.memory.textures,
        })
      }
    }
    animate()

    function handleResize() {
      if (!containerRef.current) return
      const width = containerRef.current.clientWidth
      const height = containerRef.current.clientHeight
      rig.resize(width / height)
      renderer.setSize(width, height)
      occlusion?.resize(width, height)
    }
    window.addEventListener('resize', handleResize)

    return () => {
      aimSunRef.current = null
      unsubscribeLighting()
      cancelAnimationFrame(animationId)
      window.removeEventListener('resize', handleResize)
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)
      rig.dispose()
      rigRef.current = null
      occlusion?.dispose()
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

  useImperativeHandle(ref, () => ({
    editCamera: (field, value) => rigRef.current?.edit(field, value),
    resetView: () => rigRef.current?.reset(),
    captureThumbnail: () => {
      const renderer = rendererRef.current
      const scene = sceneRef.current
      const camera = rigRef.current?.base
      if (!renderer || !scene || !camera) {
        return Promise.reject(new Error('The avatar scene is not mounted'))
      }
      // The drawing buffer is not preserved, so it is black once the browser composites
      // the frame. Draw and read it in the same task.
      renderer.render(scene, camera)
      return captureThumbnail(renderer.domElement)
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
      {contextLost && (
        <div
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
            zIndex: 20,
          }}
        >
          <div style={{ textAlign: 'center' }}>
            <p style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>WebGL context lost</p>
            <p style={{ color: '#aaa', fontSize: '0.875rem' }}>Waiting for GPU to recover...</p>
          </div>
        </div>
      )}
    </div>
  )
}
