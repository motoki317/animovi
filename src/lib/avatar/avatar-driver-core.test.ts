// @vitest-environment node
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { rolldown } from 'rolldown'
import { Euler, Quaternion } from 'three'
import { expect, it } from 'vitest'
import type { TrackingFrame } from '../tracking/tracking-frame'
import { responseTime } from '../math/exponential-smoother'
import { AvatarDriverCore } from './avatar-driver-core'

const bindings = { presets: ['aa'], customs: [], lookAt: 'bone' } as const
const orbit = new Quaternion()
const settings = { smoothing: 0, parts: { face: true, torso: true, arms: true, hands: true } }
const blank: TrackingFrame = { timestamp: 0, source: { width: 1, height: 1 }, placement: null, view: null,
  face: null, body: null, leftHand: null, rightHand: null }
const leftArm = { elbow: { x: -0.8, y: 0, z: 0 }, hand: { x: -0.8, y: 0.75, z: 0 }, width: 1, visibility: 1 }
const turned = new Quaternion().setFromEuler(new Euler(0.2, 0.4, -0.3))
const face = { rotation: turned.toArray(), gaze: { x: 1, y: 0 }, blendshapes: { jawOpen: 1 } }

it('bundles and draws without a browser or renderer', async () => {
  await using bundle = await rolldown({ input: resolve(import.meta.dirname, 'avatar-driver-core.ts') })
  const { output: [chunk] } = await bundle.generate({ format: 'iife', name: 'engine' })
  expect(chunk.code).not.toMatch(/\b(window|document)\b/)
  runInNewContext(chunk.code + `;new engine.AvatarDriverCore([], ${JSON.stringify(bindings)}).update(0, 0.03, ${JSON.stringify(settings)})`)
})

it('samples only the newest timestamp and sequence once per draw', () => {
  const core = new AvatarDriverCore(['head'], bindings)
  core.observe({ ...blank, face }, 1)
  core.observe(blank, 2)
  core.observe({ ...blank, face }, 1)
  core.observe({ ...blank, timestamp: -1, face }, 3)
  const draw = () => core.update(1, 0.03, settings, orbit).expressions.weights[0]
  expect(draw()).toBeUndefined()
  core.observe({ ...blank, face }, 2)
  expect(draw()).toBeUndefined()
  core.observe({ ...blank, face, timestamp: 1 })
  expect(draw()).toBeGreaterThan(0)
})

it('does not subtract an absent upper arm from the wrist target', () => {
  const core = new AvatarDriverCore(['leftHand'], bindings)
  const finger = { curl: 0, spread: 0 }
  core.observe({ ...blank, body: { torso: orbit.toArray(), leftArm, rightArm: null },
    leftHand: { wrist: turned.toArray(), fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger } } })
  const { rotations } = core.update(0, 0.03, settings, orbit)
  expect(rotations).toHaveLength(1)
  expect(rotations[0]!.angleTo(turned)).toBeLessThan(1e-6)
})

it.each([[false, true], [true, false]])('samples torso=%s independently of arms=%s', (torso, arms) => {
  const core = new AvatarDriverCore(['spine', 'leftLowerArm'], bindings)
  core.observe({ ...blank, body: { torso: turned.toArray(), leftArm, rightArm: null } })
  const { rotations } = core.update(0, 1 / 30, { ...settings, parts: { ...settings.parts, torso, arms } })
  expect(!!rotations[0]).toBe(torso)
  expect(!!rotations[1]).toBe(arms)
})

it('calibrates the filtered camera-space head before applying orbit and parent rotation', () => {
  const bones = ['spine', 'head']
  const control = new AvatarDriverCore(bones, bindings)
  const calibrated = new AvatarDriverCore(bones, bindings)
  const identity = new AvatarDriverCore(bones, bindings)
  const headFront = new Quaternion().setFromEuler(new Euler(-0.1, 0.5, 0.4))
  const camera = new Quaternion().setFromEuler(new Euler(0.3, 0.1, -0.3))
  const body = { torso: camera.toArray(), leftArm: null, rightArm: null }
  for (const core of [control, calibrated, identity]) {
    core.observe({ ...blank, body, face: { ...face, rotation: orbit.toArray() } })
    core.update(0, 1 / 30, settings, camera)
    core.observe({ ...blank, timestamp: 30, face, body })
  }
  const smooth = { ...settings, smoothing: 0.5 }
  const before = control.update(30, 1 / 30, smooth, camera)
  const after = calibrated.update(30, 1 / 30, { ...smooth, headFront }, camera)
  const unchanged = identity.update(30, 1 / 30, { ...smooth, headFront: new Quaternion() }, camera)
  expect(unchanged.rotations.map((q) => q?.toArray())).toEqual(before.rotations.map((q) => q?.toArray()))
  const detected = orbit.clone().slerp(turned, 0.5)
  expect(calibrated.detectedHead!.angleTo(detected)).toBeLessThan(1e-6)
  expect(calibrated.detectedHead!.toArray()).toEqual(control.detectedHead!.toArray())
  const expected = camera.clone().multiply(headFront.clone().invert()).multiply(detected)
  expect(after.rotations[0]!.clone().multiply(after.rotations[1]!).angleTo(expected)).toBeLessThan(1e-6)
})

it('can capture current head as front, but cannot capture a held or expired face', () => {
  const core = new AvatarDriverCore(['head'], bindings)
  expect(core.detectedHead).toBeNull()
  core.observe({ ...blank, face })
  core.update(0, 1, settings)
  const headFront = core.detectedHead!
  expect(core.update(1, 1, { ...settings, headFront }).rotations[0]!.angleTo(orbit)).toBeLessThan(1e-6)
  core.observe({ ...blank, timestamp: 2 })
  expect(core.update(2, 1, settings).rotations[0]!.angleTo(turned)).toBeLessThan(1e-6)
  expect(core.detectedHead).toBeNull()
  core.observe({ ...blank, timestamp: 3, face })
  core.update(3, 1, settings)
  expect(core.detectedHead).not.toBeNull()
  core.update(1003, 1, settings)
  expect(core.detectedHead).toBeNull()
})

it.each([0, 1200])('restores the webcam state after phone expiry (last webcam face at %i ms)', lastGood => {
  const webcam = new AvatarDriverCore(['head'], bindings)
  const mixed = new AvatarDriverCore(['head'], bindings)
  const phone = { timestamp: 1100, face: { ...face, blendshapes: { jawOpen: 0.5 } } }
  const smooth = { ...settings, smoothing: 0.8 }
  const draw = (now: number) => [webcam.update(now, 0.016, smooth), mixed.update(now, 0.016, smooth, orbit, phone)]
  const observeBoth = (timestamp: number, sample: TrackingFrame['face']) => {
    for (const core of [webcam, mixed]) core.observe({ ...blank, timestamp, face: sample })
  }
  observeBoth(0, face)
  draw(0)
  observeBoth(1000, null)
  draw(1000)
  draw(1100)
  if (lastGood === 1200) {
    observeBoth(lastGood, { rotation: turned.clone().invert().toArray(), gaze: { x: -1, y: 1 }, blendshapes: { jawOpen: 0.25 } })
    draw(lastGood)
  }
  observeBoth(1300, null)
  draw(1300)
  const [hidden, visible] = draw(1600)
  expect(visible.blendshapes.jawOpen).not.toBeCloseTo(hidden.blendshapes.jawOpen!)
  for (const now of [1601, 1950, 2300]) {
    const [control, fallback] = draw(now)
    expect(fallback.blendshapes).toEqual(control.blendshapes)
    expect(fallback.raw).toEqual(control.raw)
    expect(fallback.rotations).toEqual(control.rotations)
    expect(fallback.expressions.gaze?.pitch ?? 0).toBe(control.expressions.gaze?.pitch ?? 0)
    expect(fallback.expressions.gaze?.yaw ?? 0).toBe(control.expressions.gaze?.yaw ?? 0)
    expect(fallback.expressions.weights[0] ?? 0).toBe(control.expressions.weights[0] ?? 0)
    expect(mixed.detectedHead).toEqual(webcam.detectedHead)
  }
})

const smooth = { ...settings, smoothing: 0.7 }
const yaw = (degrees: number) => new Quaternion().setFromEuler(new Euler(0, degrees * Math.PI / 180, 0))
const degrees = (q: Quaternion) => 2 * Math.atan2(q.y, q.w) * 180 / Math.PI
const turn = (timestamp: number, angle: number) => ({ ...blank, timestamp, face: { ...face, rotation: yaw(angle).toArray() } })

it('holds the last result through lost and misread frames instead of easing to rest', () => {
  const core = new AvatarDriverCore(['spine', 'head', 'leftUpperArm'], bindings)
  const body = { torso: yaw(20).toArray(), leftArm, rightArm: null }
  core.observe({ ...turn(0, 40), body })
  const draw = (now: number) => core.update(now, 1 / 60, smooth)
  for (let i = 0; i < 24; i++) draw(i * 1000 / 60)
  const { rotations } = draw(400)
  expect(rotations.every(q => q!.angleTo(orbit) > 0.1)).toBe(true)
  for (let i = 1; i <= 180; i++) {
    const now = 400 + i * 1000 / 60
    if (i % 6 === 0) core.observe(i === 90 ? { ...blank, timestamp: now, body: { ...body, torso: null } } : { ...blank, timestamp: now })
    const held = draw(now)
    held.rotations.forEach((q, j) => expect(q!.angleTo(rotations[j]!)).toBeLessThan(1e-6))
    expect(held.blendshapes.jawOpen).toBeCloseTo(1, 6)
  }
})

it.each([400, 800])('approaches each result every %i ms exponentially at any draw rate without stepping back', interval => {
  const tau = responseTime(1 - smooth.smoothing)
  for (const hz of [25, 50, 125]) {
    const dt = 1000 / hz
    const core = new AvatarDriverCore(['head'], bindings)
    core.observe(turn(-2000, 0))
    let previous = 0, beforeLast = 0
    for (let now = -2000; now <= 4 * interval; now += dt) {
      if (now > 0 && now % interval === 0 && now <= 3 * interval) core.observe(turn(now, now / interval * 10))
      else if (now > 0 && now % interval === interval / 2) core.observe({ ...blank, timestamp: now })
      const angle = degrees(core.update(now, dt / 1000, smooth).rotations[0]!)
      expect(angle).toBeGreaterThanOrEqual(previous - 1e-9)
      if (now === 3 * interval - dt) beforeLast = angle
      if (now >= 3 * interval) expect(30 - angle).toBeCloseTo((30 - beforeLast) * Math.exp(-(now - 3 * interval + dt) / 1000 / tau), 3)
      previous = angle
    }
  }
})

it('rests an arm only after frames that see the body miss its pose arm for over 500 ms', () => {
  const core = new AvatarDriverCore(['leftUpperArm'], bindings)
  const body = { torso: null, leftArm, rightArm: null }
  const draw = (now: number) => core.update(now, 1 / 30, settings).rotations[0]!
  core.observe({ ...blank, body })
  const raised = draw(0)
  for (const now of [100, 500]) {
    core.observe({ ...blank, timestamp: now, body: { ...body, leftArm: null } })
    expect(draw(now).angleTo(raised)).toBeLessThan(1e-6)
  }
  core.observe({ ...blank, timestamp: 501, body: { ...body, leftArm: null } })
  expect(draw(501).angleTo(new Quaternion().setFromEuler(new Euler(0, 0, Math.PI / 2.5)))).toBeLessThan(1e-6)
})

it('tracks wrist rotation but not finger curl or spread with Hand Tracking off', () => {
  const core = new AvatarDriverCore(['leftUpperArm', 'leftLowerArm', 'leftHand', 'leftIndexProximal'], bindings)
  const wristTarget = new Quaternion().setFromEuler(new Euler(0.2, 0.4, -0.8))
  const finger = { curl: 1, spread: 1 }
  const hand = { wrist: wristTarget.toArray(), fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger } }
  core.observe({ ...blank, body: { torso: null, leftArm, rightArm: null }, leftHand: hand })
  const { rotations } = core.update(0, 1 / 30, { ...settings, parts: { ...settings.parts, hands: false } })
  const wrist = rotations[0]!.clone().multiply(rotations[1]!).multiply(rotations[2]!)
  expect(wrist.angleTo(wristTarget)).toBeLessThan(1e-6)
  expect(rotations[3]).toBeUndefined()
})

it.each([
  ['left', 0, 90, 80], ['right', 0, 90, 70],
  ['left', 90, 0, 45], ['right', 90, 0, 20],
] as const)('limits %s wrist swing at y=%i, z=%i to %i degrees', (side, y, z, limit) => {
  const core = new AvatarDriverCore([`${side}UpperArm`, `${side}LowerArm`, `${side}Hand`], bindings)
  const sign = side === 'left' ? -1 : 1
  const arm = { ...leftArm, elbow: { x: sign * 0.8, y: 0, z: 0 }, hand: { x: sign * 1.55, y: 0, z: 0 } }
  const finger = { curl: 0, spread: 0 }
  const wrist = new Quaternion().setFromEuler(new Euler(0, y * Math.PI / 180, z * Math.PI / 180))
  core.observe({ ...blank, body: { torso: null, leftArm: arm, rightArm: arm },
    [`${side}Hand`]: { wrist: wrist.toArray(), fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger } } })
  const hand = core.update(0, 1 / 30, settings).rotations[2]!
  expect(hand.angleTo(orbit) * 180 / Math.PI).toBeCloseTo(limit)
})
