// @vitest-environment node
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { rolldown } from 'rolldown'
import { Euler, Quaternion } from 'three'
import { expect, it } from 'vitest'
import type { TrackingFrame } from '../tracking/frame-buffer'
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
