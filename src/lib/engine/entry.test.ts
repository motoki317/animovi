// @vitest-environment node
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { rolldown } from 'rolldown'
import { expect, it } from 'vitest'
import { Quaternion, Matrix4, Vector3 } from 'three'
import { Engine } from './engine'
import * as Entry from './entry'
import type { TrackingFrame } from '../tracking/tracking-frame'
import { DEFAULT_FRAMING } from '../camera/framing'
import { smoothingControl } from '../tracking-controls'

it('decodes every packed draw in a bare host across loss and source restart', async () => {
  await using bundle = await rolldown({ input: resolve(import.meta.dirname, 'entry.ts') })
  const {
    output: [chunk],
  } = await bundle.generate({ format: 'iife', name: 'Animovi' })
  expect(chunk.code).not.toMatch(/\b(window|document|navigator)\b/)
  const api: typeof Entry = runInNewContext(chunk.code + ';Animovi')
  const bones = ['head', 'leftLowerArm'],
    bindings = { presets: ['aa'], customs: ['BrowInnerUp'], lookAt: 'bone' } as const
  const metrics = { anchor: [0.1, 1, 0], unit: 0.5 }
  const config = {
    bones,
    bindings,
    rest: {
      pose: { hips: { position: [0, 0.5, 0] }, head: { position: [0, 0.5, 0] } },
      world: new Matrix4().makeTranslation(0.1, 0, 0).toArray(),
    },
  }
  const layout: Entry.Layout = JSON.parse(api.create(JSON.stringify(config)))
  const engine = new Engine(bones, bindings, { ...metrics, anchor: new Vector3(...metrics.anchor) })
  const { offsets, targets, blendshapes } = layout
  expect(typeof offsets.expressions).toBe('number')
  expect(layout.bones).toEqual(bones)
  expect(targets).toEqual(engine.driver.expressions.targets)
  expect(layout.capabilities).toEqual(engine.driver.expressions.capabilities)
  expect(new Set(blendshapes).size).toBe(51)
  const settings = {
    smoothing: 0,
    parts: { face: true, torso: true, arms: false, hands: false },
    cameraFollow: 'position-and-angle' as const,
    positionSmoothing: 0.3,
    angleSmoothing: 0.8,
    aspect: 1.5,
    framing: DEFAULT_FRAMING,
  }
  const headFront = new Quaternion(0, Math.sin(0.1), 0, Math.cos(0.1))
  let previous: Float32Array | undefined
  function draw(now: number) {
    const packed = api.draw(
      now,
      1 / 30,
      previous ? undefined : JSON.stringify({ ...settings, headFront: headFront.toArray() }),
    )
    if (previous) expect(packed).toBe(previous)
    expect(Object.prototype.toString.call(packed)).toBe('[object Float32Array]')
    expect(packed.length).toBe(layout.size)
    previous = packed
    const { camera, C, driver, detectedHead } = engine.draw(now, 1 / 30, { ...settings, headFront })
    const read = (start: number, values: readonly number[]) =>
      expect(Array.from(packed.slice(start, start + values.length))).toEqual(values.map(Math.fround))
    bones.forEach((name, i) => read(offsets.bones[name], driver.rotations[i]?.toArray() ?? Array(4).fill(NaN)))
    targets.forEach((_, i) => read(offsets.expressions + i, [driver.expressions.weights[i] ?? NaN]))
    read(offsets.gaze, [driver.expressions.gaze?.pitch ?? NaN, driver.expressions.gaze?.yaw ?? NaN])
    read(offsets.position, camera.position.toArray())
    read(offsets.quaternion, camera.quaternion.toArray())
    read(offsets.C, C.toArray())
    read(offsets.detectedHead, detectedHead?.toArray() ?? Array(4).fill(NaN))
    blendshapes.forEach((name) => read(offsets.blendshapes[name], [driver.blendshapes[name] ?? NaN]))
    return packed
  }
  function observe(epoch: number, seq: number, timestamp: number, score: number, accepted = true) {
    const frame: TrackingFrame = {
      timestamp,
      source: { width: 1, height: 1 },
      placement: { anchor: { x: score / 4, y: 0 }, scale: 1 + score },
      view: {
        shoulderToFaceX: score,
        shoulderToFaceY: score,
        shoulderDepthRatio: score,
        shoulderWidth: 2 - score,
        shoulderVisibility: 1,
      },
      body: { torso: [0, 0, 0, 1], leftArm: null, rightArm: null },
      leftHand: null,
      rightHand: null,
      face: {
        rotation: [0, 0, 0, 1],
        gaze: { x: score, y: -score },
        blendshapes: { jawOpen: score, browInnerUp: score },
      },
    }
    expect(api.observe(epoch, seq, JSON.stringify(frame))).toBe(accepted)
    expect(engine.observe(epoch, seq, frame)).toBe(accepted)
  }
  draw(0)
  for (let seq = 1; seq <= 15; seq++) observe(1, seq, seq, 0.2)
  observe(1, 16, 20, 1)
  const moving = draw(25)
  expect(moving[offsets.C + 1]).not.toBe(0)
  const head = new Quaternion().fromArray(moving, offsets.C).multiply(headFront.clone().invert())
  head.toArray().forEach((value, i) => expect(moving[offsets.bones.head + i]).toBeCloseTo(value, 6))
  expect(moving[offsets.blendshapes.jawOpen]).toBeCloseTo(0.9)
  draw(58)
  const aa = offsets.expressions + targets.findIndex(t => t.name === 'aa')
  expect(draw(1060)[aa]).toBeGreaterThan(0)
  observe(2, 1, 1100, 0.5)
  observe(1, 17, 1101, 1, false)
  observe(2, 1, 1102, 1, false)
  expect(draw(1110)[offsets.C + 1]).toBe(0)

  const pageFrame: TrackingFrame = {
    timestamp: 200, source: { width: 1, height: 1 }, body: null, leftHand: null, rightHand: null,
    placement: null, view: null, face: { rotation: [0, 0, 0, 1], gaze: { x: 0, y: 0 }, blendshapes: { jawOpen: 1 } },
  }
  const hostTime = 10000
  expect(api.observe(3, 1, JSON.stringify(pageFrame), hostTime)).toBe(true)
  const jaw = offsets.blendshapes.jawOpen
  const fresh = api.draw(hostTime + 500, 0.5)
  expect(fresh[jaw]).toBeCloseTo(1)
  expect(fresh[offsets.detectedHead]).not.toBeNaN()
  const held = api.draw(hostTime + 1000, 0.5)
  expect(held[jaw]).toBeCloseTo(1)
  expect(held[offsets.detectedHead]).toBeNaN()
  expect(api.observePhone('jawOpen&75|=head#0,0,0,0,0,0|rightEye#0,0,0|leftEye#0,0,0|', hostTime + 1001)).toBe(true)
  expect(api.draw(hostTime + 1001, 1)[jaw]).toBeCloseTo(0.75)
})

it('keeps calibrating position but not angle while pose tracking is disabled', () => {
  const engine = new Engine([], { presets: [], customs: [], lookAt: 'none' }, { anchor: new Vector3(), unit: 1 })
  engine.draw(0, 1 / 30, {
    cameraFollow: 'position-and-angle',
    positionSmoothing: 0,
    angleSmoothing: 0,
    framing: DEFAULT_FRAMING,
    aspect: 1,
    smoothing: 0,
    parts: { face: true, torso: false, arms: false, hands: false },
  })
  for (let i = 0; i < 15; i++)
    engine.observe(1, i, {
      timestamp: i,
      source: { width: 1, height: 1 },
      face: null,
      leftHand: null,
      rightHand: null,
      placement: { anchor: { x: 0, y: 0 }, scale: 1 },
      body: { torso: [0, 0, 0, 1], leftArm: null, rightArm: null },
      view: {
        shoulderWidth: 1,
        shoulderDepthRatio: 0,
        shoulderToFaceX: 0,
        shoulderToFaceY: 0,
        shoulderVisibility: 1,
      },
    })
  expect(engine.follower.ready).toBe(true)
  expect(engine.follower.angleReady).toBe(false)
})

it('smooths as much as the app does by default until the host sends its own', () => {
  const settings = JSON.stringify({
    smoothing: smoothingControl.initial, parts: { face: true, torso: true, arms: true, hands: true },
    cameraFollow: 'off', positionSmoothing: 0, angleSmoothing: 0, framing: DEFAULT_FRAMING, aspect: 1,
  } satisfies Entry.PackedSettings)
  const [byDefault, bySettings] = [undefined, settings].map((json) => {
    const { offsets }: Entry.Layout = JSON.parse(Entry.create(JSON.stringify({
      bones: ['spine'], bindings: { presets: [], customs: [], lookAt: 'none' }, metrics: { anchor: [0, 1, 0], unit: 1 },
    })))
    Entry.observe(1, 1, JSON.stringify({
      timestamp: 0, source: { width: 1, height: 1 }, placement: null, view: null, face: null, leftHand: null, rightHand: null,
      body: { torso: [0, 0, Math.SQRT1_2, Math.SQRT1_2], leftArm: null, rightArm: null },
    } satisfies TrackingFrame))
    return Entry.draw(0, 1 / 30, json).slice(offsets.bones.spine, offsets.bones.spine + 4)
  })
  expect(byDefault).toEqual(bySettings)
})

it('eases the moving camera back to the front when pose tracking is turned off', () => {
  const engine = new Engine([], { presets: [], customs: [], lookAt: 'none' }, { anchor: new Vector3(), unit: 1 })
  const azimuth = (torso: boolean) => engine.draw(0, 0.1, {
    cameraFollow: 'position-and-angle', positionSmoothing: 0, angleSmoothing: 0.4, framing: DEFAULT_FRAMING,
    aspect: 1, smoothing: 0, parts: { face: true, torso, arms: false, hands: false },
  }).follow.azimuth
  for (let seq = 0; seq < 16; seq++) {
    const turn = seq === 15 ? 1 : 0
    engine.observe(1, seq, {
      timestamp: seq, source: { width: 1, height: 1 }, face: null, leftHand: null, rightHand: null,
      placement: { anchor: { x: 0, y: 0 }, scale: 1 },
      body: { torso: [0, 0, 0, 1], leftArm: null, rightArm: null },
      view: { shoulderWidth: 2 - turn, shoulderDepthRatio: turn, shoulderToFaceX: turn, shoulderToFaceY: 0, shoulderVisibility: 1 },
    })
  }
  for (let i = 0; i < 50; i++) azimuth(true)
  const turned = Math.abs(azimuth(true))
  expect(turned).toBeGreaterThan(0.1)
  const first = Math.abs(azimuth(false))
  expect(first).toBeLessThan(turned)
  expect(first).toBeGreaterThan(turned / 2)
  for (let i = 0; i < 50; i++) azimuth(false)
  expect(azimuth(false)).toBeCloseTo(0)
})

it('recenters the packed camera and resumes position follow after recalibration', () => {
  const { offsets }: Entry.Layout = JSON.parse(Entry.create(JSON.stringify({
    bones: [], bindings: { presets: [], customs: [], lookAt: 'none' }, metrics: { anchor: [0, 1, 0], unit: 1 },
  })))
  let seq = 0
  function observe(x: number) {
    const frame: TrackingFrame = {
      timestamp: ++seq, source: { width: 1, height: 1 }, placement: { anchor: { x, y: 0 }, scale: 1 },
      face: null, view: null, body: null, leftHand: null, rightHand: null,
    }
    expect(Entry.observe(1, seq, JSON.stringify(frame))).toBe(true)
  }
  function camera(cameraFollow?: 'off' | 'position') {
    const packed = Entry.draw(seq, 1 / 30, cameraFollow && JSON.stringify({
      cameraFollow, smoothing: 0, positionSmoothing: 0, angleSmoothing: 0, aspect: 1, framing: DEFAULT_FRAMING,
      parts: { face: true, torso: true, arms: false, hands: false },
    } satisfies Entry.PackedSettings))
    return packed.slice(offsets.position, offsets.quaternion + 4)
  }
  const base = camera('off')
  for (let i = 0; i < 15; i++) observe(0)
  observe(0.25)
  expect(camera('position')).not.toEqual(base)
  Entry.recenter()
  expect(camera()).toEqual(base)
  for (let i = 0; i < 15; i++) observe(0.25)
  expect(camera()).toEqual(base)
  observe(0)
  expect(camera()).not.toEqual(base)
})

it('selects the phone on draw without refreshing webcam arms or hands', () => {
  const { offsets }: Entry.Layout = JSON.parse(
    Entry.create(
      JSON.stringify({
        bones: ['leftLowerArm', 'leftIndexProximal'],
        bindings: { presets: [], customs: [], lookAt: 'bone' },
        metrics: { anchor: [0, 1, 0], unit: 1 },
      }),
    ),
  )
  const finger = { curl: 1, spread: 0 }
  const webcam: TrackingFrame = {
    timestamp: 0, source: { width: 640, height: 480 }, view: null, placement: null, rightHand: null,
    body: { leftArm: { elbow: { x: -0.8, y: 0, z: 0 }, hand: { x: -0.8, y: 0.75, z: 0 }, width: 1, visibility: 1 }, torso: null, rightArm: null },
    leftHand: { wrist: null, fingers: { index: finger, thumb: finger, middle: finger, ring: finger, pinky: finger } },
    face: { rotation: [0, 0, 0, 1], gaze: { x: 0, y: 0 }, blendshapes: { jawOpen: 0.8 } },
  }
  const phone = 'eyeWide_L&50|jawOpen&20|=head#0,0,0,0,0,0|rightEye#0,19,0|leftEye#0,19,0|'
  expect(Entry.observePhone(phone, 0)).toBe(true)
  expect(Entry.draw(0, 1)[offsets.blendshapes.jawOpen]).toBeCloseTo(0.2)
  Entry.observe(0, 1, JSON.stringify(webcam))
  expect(Entry.observePhone(phone, 100)).toBe(true)
  expect(Entry.observePhone(phone, 99)).toBe(false)
  expect(Entry.observePhone('', 600)).toBe(false)
  const fresh = Entry.draw(600, 1)
  expect(fresh[offsets.blendshapes.jawOpen]).toBeCloseTo(0.2)
  expect(fresh[offsets.gaze + 1]).toBeCloseTo(-Math.PI / 6)
  expect(fresh[offsets.bones.leftLowerArm + 1]).toBeCloseTo(Math.sin(-Math.PI / 4))
  expect(fresh[offsets.bones.leftIndexProximal + 2]).toBeCloseTo(Math.sin(Math.PI / 4))
  const fallback = Entry.draw(601, 1)
  expect(fallback[offsets.blendshapes.jawOpen]).toBeCloseTo(0.8)
  expect(fallback[offsets.blendshapes.eyeWideLeft]).toBeNaN()
})
