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
