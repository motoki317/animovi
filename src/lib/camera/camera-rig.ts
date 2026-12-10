import { PerspectiveCamera, Spherical, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { AvatarMetrics } from '../avatar/avatar-metrics'
import { DEFAULT_FRAMING, MIN_DISTANCE, type CameraFraming } from './framing'
import { baseCamera, composeCamera, lens, MAX_DISTANCE, polarLimits, type RigFollow } from './compose-camera'

export class CameraRig {
  readonly base = new PerspectiveCamera(lens.fov, 1, lens.near, lens.far)
  readonly camera = this.base.clone()
  readonly controls: OrbitControls
  private metrics: AvatarMetrics | null = null
  private dirty = false
  private interacting = false
  private changed = false
  private quietTicks = 0
  private timeout?: ReturnType<typeof setTimeout>
  private pending: CameraFraming | null = null

  constructor(
    canvas: HTMLCanvasElement,
    private read: () => CameraFraming | null,
    private persist: (value: CameraFraming | null) => void,
    private applied: (value: CameraFraming | null) => void
  ) {
    this.controls = new OrbitControls(this.base, canvas)
    this.controls.enabled = false
    this.controls.enableDamping = true
    Object.assign(this.controls, polarLimits)
    this.controls.addEventListener('start', () => {
      this.interacting = this.dirty = true
      this.quietTicks = 0
    })
    this.controls.addEventListener('end', () => {
      this.interacting = false
    })
    this.controls.addEventListener('change', () => {
      if (!this.metrics || (!this.controls.enableDamping && !this.dirty)) return
      const framing = this.framing()
      this.applied(framing)
      if (!this.dirty) return
      this.changed = true
      clearTimeout(this.timeout)
      this.pending = framing
      this.timeout = setTimeout(this.flush, 300)
    })
    window.addEventListener('pagehide', this.flush)
  }

  private framing(): CameraFraming {
    const { unit, anchor } = this.metrics!
    const { target } = this.controls
    const s = new Spherical().setFromVector3(new Vector3().subVectors(this.base.position, target))
    return {
      azimuth: s.theta,
      polar: s.phi,
      distance: s.radius / unit,
      offset: target.clone().sub(anchor).divideScalar(unit).toArray(),
    }
  }

  private flush = () => {
    if (!this.pending) return
    clearTimeout(this.timeout)
    this.persist(this.pending)
    this.pending = null
  }

  setMetrics(metrics: AvatarMetrics | null) {
    this.flush()
    this.metrics = metrics
    this.controls.enabled = !!metrics
    if (!metrics) {
      this.applied(null)
      return
    }
    this.controls.minDistance = MIN_DISTANCE * metrics.unit
    this.controls.maxDistance = MAX_DISTANCE * metrics.unit
    this.apply(this.read() ?? DEFAULT_FRAMING)
  }

  private apply(f: CameraFraming) {
    clearTimeout(this.timeout)
    this.pending = null
    this.interacting = this.dirty = this.changed = false
    const controls = this.controls
    // Drain residual orbit/pan before replacing the pose, not after it.
    controls.enableDamping = false
    controls.update()
    const base = baseCamera(f, this.metrics!, this.base.aspect)
    controls.target.copy(base.target)
    this.base.position.copy(base.camera.position)
    controls.update()
    controls.enableDamping = true
    const applied = this.framing()
    this.applied(applied)
    return applied
  }

  edit(field: 'height' | 'distance', value: number) {
    if (!this.metrics) return
    const f = this.framing()
    if (field === 'height') f.offset[1] = value
    else f.distance = value
    this.persist(this.apply(f))
  }

  reset() {
    if (!this.metrics) return
    this.persist(null)
    this.apply(DEFAULT_FRAMING)
  }

  update() {
    if (!this.metrics) return
    this.controls.update()
    if (this.dirty && !this.interacting) {
      this.quietTicks = this.changed ? 0 : this.quietTicks + 1
      if (this.quietTicks >= 2) {
        // OrbitControls can stop reporting changes before its residual pan/orbit reaches zero.
        this.controls.enableDamping = false
        this.controls.update()
        this.controls.enableDamping = true
        this.dirty = false
      }
    }
    this.changed = false
  }

  get cameraBase() {
    const { target, minDistance, minPolarAngle, maxPolarAngle } = this.controls
    return { camera: this.base, anchor: this.metrics?.anchor ?? null, target, minDistance, minPolarAngle, maxPolarAngle }
  }

  applyPose(pose: ReturnType<typeof composeCamera>['camera']) {
    this.camera.position.copy(pose.position)
    this.camera.quaternion.copy(pose.quaternion)
    return this.camera
  }

  compose(follow?: RigFollow) {
    const { camera, C } = composeCamera(this.cameraBase, follow)
    return { camera: this.applyPose(camera), C }
  }

  resize(aspect: number) {
    for (const camera of [this.base, this.camera]) {
      camera.aspect = aspect
      camera.updateProjectionMatrix()
    }
  }

  dispose() {
    this.flush()
    window.removeEventListener('pagehide', this.flush)
    this.controls.dispose()
  }
}
