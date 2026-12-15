// @vitest-environment node
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { rolldown } from 'rolldown'
import { Euler, Quaternion } from 'three'
import { expect, it } from 'vitest'
import type { TrackingFrame } from '../tracking/tracking-frame'
import { AvatarDriverCore } from './avatar-driver-core'

const bindings = { presets: ['aa'], customs: [], lookAt: 'bone' } as const
const orbit = new Quaternion()
const settings = { smoothing: 0, parts: { face: true, torso: true, arms: true, hands: true } }
const blank: TrackingFrame = { timestamp: 0, source: { width: 1, height: 1 }, placement: null, view: null,
  face: null, body: null, leftHand: null, rightHand: null }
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
  core.observe({ ...blank, body: { torso: orbit.toArray(), leftArm: { upper: turned.toArray(), elbowFlex: 1, visibility: 1 }, rightArm: null },
    leftHand: { wrist: turned.toArray(), fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger } } })
  const { rotations } = core.update(0, 0.03, settings, orbit)
  expect(rotations).toHaveLength(1)
  expect(rotations[0]!.angleTo(turned)).toBeLessThan(1e-6)
})

it.each([[false, true], [true, false]])('samples torso=%s independently of arms=%s', (torso, arms) => {
  const core = new AvatarDriverCore(['spine', 'leftLowerArm'], bindings)
  core.observe({ ...blank, body: { torso: turned.toArray(), leftArm: { upper: turned.toArray(), elbowFlex: 1, visibility: 1 }, rightArm: null } })
  const { rotations } = core.update(0, 1 / 30, { ...settings, parts: { ...settings.parts, torso, arms } })
  expect(!!rotations[0]).toBe(torso)
  expect(!!rotations[1]).toBe(arms)
})

it('holds the last good spine pose then eases to rest through repeated torso misreads', () => {
  const core = new AvatarDriverCore(['spine'], bindings)
  const body = { torso: turned.toArray(), leftArm: null, rightArm: null }
  core.observe({ ...blank, body })
  const draw = (time: number) => core.update(time, 1 / 30, settings).rotations[0]!.angleTo(orbit)
  const initial = draw(0)
  expect(initial).toBeGreaterThan(0)
  for (const [time, weight] of [[250, 1], [750, 0.5], [1000, 0]]) {
    core.observe({ ...blank, timestamp: time, body: { ...body, torso: null } })
    expect(draw(time)).toBeCloseTo(initial * weight, 6)
  }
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

it.each([0, 1200])('restores the webcam loss state after phone expiry (last webcam face at %i ms)', lastGood => {
  const webcam = new AvatarDriverCore(['head'], bindings)
  const mixed = new AvatarDriverCore(['head'], bindings)
  const phone = { timestamp: 1100, face }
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
  expect(visible.blendshapes.jawOpen).toBeGreaterThan(hidden.blendshapes.jawOpen ?? 0)
  for (const now of [1601, 1950, 2300]) {
    const [control, fallback] = draw(now)
    if (now === 1601 && lastGood === 0) {
      expect(fallback.expressions.weights[0]).toBe(0)
      expect(fallback.expressions.gaze).toEqual({ pitch: 0, yaw: 0 })
    }
    expect(fallback.blendshapes).toEqual(control.blendshapes)
    expect(fallback.raw).toEqual(control.raw)
    expect(fallback.rotations).toEqual(control.rotations)
    expect(fallback.expressions.gaze?.pitch ?? 0).toBe(control.expressions.gaze?.pitch ?? 0)
    expect(fallback.expressions.gaze?.yaw ?? 0).toBe(control.expressions.gaze?.yaw ?? 0)
    expect(fallback.expressions.weights[0] ?? 0).toBe(control.expressions.weights[0] ?? 0)
    expect(mixed.detectedHead).toEqual(webcam.detectedHead)
  }
})

const smooth = { ...settings, smoothing: 0.5 }
const yaw = (degrees: number) => new Quaternion().setFromEuler(new Euler(0, degrees * Math.PI / 180, 0))
const degrees = (q: Quaternion) => 2 * Math.atan2(q.y, q.w) * 180 / Math.PI
const turn = (timestamp: number, angle: number, sign = 1) => {
  const q = yaw(angle)
  const rotation = new Quaternion(sign * q.x, sign * q.y, sign * q.z, sign * q.w).toArray()
  return { ...blank, timestamp, face: { ...face, rotation } }
}

it('keeps moving throughout each 10 Hz interval at 30, 60 and 120 Hz draw rates', () => {
  const endAngles = [60, 30, 120].map(hz => {
    const core = new AvatarDriverCore(['head'], bindings)
    const angles: number[] = []
    for (let i = 0; i <= hz; i++) {
      const now = 1000 * i / hz
      angles.push(degrees(core.update(now, 1 / hz, { ...settings, smoothing: 0.7 }).rotations[0]!))
      if (i % (hz / 10) === 0) core.observe(turn(now, now / 10))
    }
    const step = hz / 30
    for (let end = 6 * hz / 10; end <= hz; end += 3 * step) {
      const early = angles[end - 2 * step] - angles[end - 3 * step]
      const late = angles[end] - angles[end - step]
      expect(late).toBeGreaterThan(early * 0.8)
      expect(late).toBeCloseTo(10 / 3, 1)
    }
    return angles[hz]
  })
  expect(Math.max(...endAngles) - Math.min(...endAngles)).toBeLessThan(1.3)
})

function movingHead(interval = 100, angle = 10, sign = 1) {
  const core = new AvatarDriverCore(['head'], bindings)
  core.observe(turn(0, 0))
  core.update(0, 1 / 30, settings)
  core.observe(turn(interval, angle, sign), 1)
  core.update(interval, 1 / 30, settings)
  return core
}

it.each([1, -1])('predicts the short arc for quaternion sign %i without changing raw output', sign => {
  const core = movingHead(100, 10, sign)
  const { raw, rotations } = core.update(150, 1 / 30, smooth)
  expect(raw[0]!.angleTo(yaw(10))).toBeLessThan(1e-6)
  expect(rotations[0]!.angleTo(yaw(12.5))).toBeLessThan(1e-6)
  expect(core.update(160, 1 / 30, settings).rotations[0]!.angleTo(yaw(10))).toBeLessThan(1e-6)
})

it.each([10, 0])('settles after a stop or reversal to %i degrees', angle => {
  const core = movingHead()
  const draw = (now: number) => degrees(core.update(now, 1 / 30, smooth).rotations[0]!)
  const peak = draw(199)
  expect(peak).toBeGreaterThan(10)
  expect(peak).toBeLessThan(20)
  core.observe(turn(200, angle))
  expect(draw(200)).toBeLessThan(peak)
  expect(draw(350)).toBeGreaterThanOrEqual(angle - 15)
  for (let i = 1; i <= 20; i++) draw(350 + i * 16)
  expect(draw(700)).toBeCloseTo(angle, 4)
})

it('falls back to the measurement past 1.5 intervals, then holds and fades', () => {
  const core = movingHead()
  const draw = (now: number) => degrees(core.update(now, 1 / 30, smooth).rotations[0]!)
  expect(draw(250)).toBeCloseTo(17.5)
  expect(draw(251)).toBeCloseTo(13.75)
  for (let i = 1; i <= 20; i++) draw(251 + i * 16)
  expect(draw(600)).toBeCloseTo(10)
  expect(draw(850)).toBeCloseTo(5)
  expect(draw(1100)).toBeCloseTo(0)
})

it.each([
  [0, 10, 50, 10], [500, 10, 550, 10.5], [501, 10, 551, 10],
  [100, 45, 150, 56.25], [100, 46, 150, 46], [100, 10, 90, 10],
])('bounds prediction for interval %i ms, step %i degrees and draw at %i ms', (interval, angle, now, expected) => {
  const core = movingHead(interval, angle)
  core.observe(turn(interval - 1, 30), 2)
  expect(degrees(core.update(now, 1 / 30, smooth).rotations[0]!)).toBeCloseTo(expected)
})

it('drops motion history even when the first frame of a new epoch has no face', () => {
  const core = movingHead()
  core.observe({ ...blank, timestamp: 120 }, 0, true)
  core.update(130, 1 / 30, smooth)
  core.observe(turn(150, 20))
  expect(degrees(core.update(175, 1 / 30, smooth).rotations[0]!)).toBeCloseTo(15)
})

it('keeps phone rotations on hold-and-ease', () => {
  const core = new AvatarDriverCore(['head'], bindings)
  core.update(0, 1 / 30, settings, orbit, turn(0, 0))
  const phone = turn(100, 10)
  core.update(100, 1 / 30, settings, orbit, phone)
  expect(degrees(core.update(150, 1 / 30, smooth, orbit, phone).rotations[0]!)).toBeCloseTo(10)
})

it('predicts spine, upper arm and wrist in world space but holds elbow flex and finger curl', () => {
  const core = new AvatarDriverCore(['spine', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'leftIndexProximal'], bindings)
  for (const timestamp of [0, 100]) {
    const angle = timestamp / 10
    const finger = { curl: angle / 20, spread: 0 }
    const leftArm = { upper: yaw(angle).toArray(), elbowFlex: angle * Math.PI / 180, visibility: 1 }
    core.observe({ ...blank, timestamp,
      body: { torso: yaw(angle).toArray(), leftArm, rightArm: null },
      leftHand: { wrist: yaw(2 * angle).toArray(), fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger } },
    })
    core.update(timestamp, 1 / 30, settings)
  }
  const [spine, upper, elbow, wrist, finger] = core.update(150, 1 / 30, smooth).rotations
  expect(degrees(spine!)).toBeCloseTo(6.25)
  const arm = spine!.clone().multiply(upper!)
  expect(degrees(arm)).toBeCloseTo(12.5)
  expect(degrees(elbow!)).toBeCloseTo(-10)
  expect(degrees(arm.multiply(elbow!).multiply(wrist!))).toBeCloseTo(25)
  expect(finger!.angleTo(orbit)).toBeCloseTo(Math.PI / 4)
})
