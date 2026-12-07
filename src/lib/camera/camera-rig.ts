import { Euler, MathUtils, PerspectiveCamera, Quaternion, Spherical, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { AvatarMetrics } from '../avatar/avatar-metrics'
import { DEFAULT_FRAMING, MIN_DISTANCE, type CameraFraming } from './framing'
import { BASE_VIEW, type FollowState } from './viewpoint-follower'

type RigFollow = Pick<FollowState, 'k' | 'x' | 'y'> & Partial<Pick<FollowState, 'azimuth' | 'elevation'>>

function targetNdc(base: number, delta: number) {
  return MathUtils.clamp(base + delta, Math.min(-0.9, base), Math.max(0.9, base))
}

export class CameraRig {
  readonly base = new PerspectiveCamera(30, 1, 0.05, 20)
  private readonly output = { camera: this.base.clone(), C: new Quaternion() }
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
    this.controls.minPolarAngle = 0.1 * Math.PI
    this.controls.maxPolarAngle = 0.9 * Math.PI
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
    this.controls.maxDistance = 8 * metrics.unit
    this.apply(this.read() ?? DEFAULT_FRAMING)
  }

  private apply(f: CameraFraming) {
    clearTimeout(this.timeout)
    this.pending = null
    this.interacting = this.dirty = this.changed = false
    const { unit, anchor } = this.metrics!
    const controls = this.controls
    // Drain residual orbit/pan before replacing the pose, not after it.
    controls.enableDamping = false
    controls.update()
    controls.target.fromArray(f.offset).multiplyScalar(unit).add(anchor)
    this.base.position.setFromSphericalCoords(f.distance * unit, f.polar, f.azimuth).add(controls.target)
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

  compose({ k, x, y, azimuth = 0, elevation = 0 }: Readonly<RigFollow> = BASE_VIEW) {
    const { camera } = this.output
    camera.position.copy(this.base.position)
    camera.quaternion.copy(this.base.quaternion)
    this.output.C.identity()
    if (!this.metrics || (k === 1 && x === 0 && y === 0 && !azimuth && !elevation)) return this.output

    const { anchor } = this.metrics
    const { target } = this.controls
    const distance = Math.max(this.controls.minDistance, this.controls.getDistance() * k)
    camera.position.sub(target)
    if (azimuth || elevation) {
      const base = new Spherical().setFromVector3(camera.position)
      const polar = MathUtils.clamp(base.phi - elevation, this.controls.minPolarAngle, this.controls.maxPolarAngle)
      camera.position.setFromSphericalCoords(distance, polar, base.theta + azimuth).add(target)
      camera.lookAt(target)
      this.output.C.setFromEuler(new Euler(base.phi - polar, azimuth, 0, 'YXZ'))
    } else camera.position.setLength(distance).add(target)
    const local = camera.worldToLocal(anchor.clone())
    const baseLocal = this.base.worldToLocal(anchor.clone())
    const baseDepth = -baseLocal.z
    const baseNdc = baseLocal.applyMatrix4(this.base.projectionMatrix)
    const tan = Math.tan(MathUtils.degToRad(camera.fov / 2))
    const dx = 2 * x / camera.aspect, dy = 2 * y
    if (-local.z < camera.near || baseDepth < camera.near ||
        Math.max(Math.abs(baseNdc.x), Math.abs(baseNdc.y)) > 1.2) {
      camera.translateX(-dx * distance * tan * camera.aspect)
      camera.translateY(-dy * distance * tan)
    } else {
      const h = -local.z * tan
      camera.translateX(local.x - targetNdc(baseNdc.x, dx) * h * camera.aspect)
      camera.translateY(local.y - targetNdc(baseNdc.y, dy) * h)
    }
    return this.output
  }

  resize(aspect: number) {
    for (const camera of [this.base, this.output.camera]) {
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
