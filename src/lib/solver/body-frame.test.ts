import { expect, it } from 'vitest'
import { Quaternion, Vector3, Euler } from 'three'
import { observe } from '../estimation/observation'
import type { Detection } from '../mediapipe/landmarker-session'
import { loadFixture, replay } from '../test-utils/tracking-fixture'
import { solveBodyFrame } from './body-frame'

function scene(aspect: number) {
  const d: Detection = {
    source: { width: 720 * aspect, height: 720 },
    leftHand: [],
    rightHand: [],
    pose: [],
    poseWorld: [],
    face: [],
    blendshapes: [],
  }
  const point = (x: number, y: number, z: number, visibility = 1) => ({
    x: 0.5 - x / aspect,
    y: 0.5 - y,
    z: z / aspect,
    visibility,
  })
  d.pose[11] = point(-0.2, 0.2, 0, 0.7)
  d.pose[12] = point(0.2, 0, 0.4)
  d.poseWorld[11] = { x: 0.2, y: -0.2, z: 0 }
  d.poseWorld[12] = { x: -0.2, y: 0, z: 0.4 }
  d.pose[13] = point(-0.2, 0.3, 0)
  d.pose[15] = point(-0.2, 0.3, -0.1, 0.7)
  d.pose[14] = point(0.3, 0, 0.4)
  d.pose[16] = point(0.4, 0, 0.4)
  for (const sign of [-1, 1]) {
    const hand = sign < 0 ? d.leftHand : d.rightHand
    hand.push(point(0, 0, 0))
    for (const lateral of [-2, -1, 0, 0.5, 1]) {
      for (let i = 0; i < 4; i++)
        hand.push(point(sign * lateral * 0.02, 0.04 + i * 0.01, -0.04 - i * 0.01))
    }
    hand[8] = point(-sign * 0.02, 0.07, -0.05)
    const wrist = d.pose[sign < 0 ? 15 : 16]
    for (const p of hand) {
      p.x += wrist.x - 0.5
      p.y += wrist.y - 0.5
    }
  }
  return d
}

it.each([16 / 9, 9 / 16])(
  'recovers camera-space limbs and ungained torso at aspect %s',
  (aspect) => {
    const { body, leftHand, rightHand } = solveBodyFrame(observe(scene(aspect)))
    const torso = new Quaternion().setFromEuler(
      new Euler(0, -Math.PI / 4, Math.atan2(-0.2, Math.hypot(0.4, 0.4)), 'YXZ'),
    )
    expect(new Quaternion(...body!.torso!).angleTo(torso)).toBeLessThan(1e-6)
    const up = new Quaternion(...body!.leftArm!.upper)
    expect(new Vector3(-1, 0, 0).applyQuaternion(up).distanceTo(new Vector3(0, 1, 0))).toBeLessThan(
      1e-6,
    )
    expect(
      new Vector3(0, 0, -1).applyQuaternion(up).distanceTo(new Vector3(0, 0, -1)),
    ).toBeLessThan(1e-6)
    expect(body!.leftArm!.elbowFlex).toBeCloseTo(Math.PI / 2)
    expect(body!.leftArm!.visibility).toBe(0.7)
    expect(new Quaternion(...body!.rightArm!.upper).angleTo(new Quaternion())).toBeLessThan(1e-6)
    expect(body!.rightArm!.elbowFlex).toBeCloseTo(0)
    for (const [hand, sign] of [
      [leftHand, -1],
      [rightHand, 1],
    ] as const) {
      const wrist = new Quaternion(...hand!.wrist!)
      expect(
        new Vector3(sign, 0, 0)
          .applyQuaternion(wrist)
          .distanceTo(new Vector3(0, 1, -1).normalize()),
      ).toBeLessThan(1e-6)
      expect(
        new Vector3(0, -1, 0).applyQuaternion(wrist).distanceTo(new Vector3(0, -1, -1).normalize()),
      ).toBeLessThan(1e-6)
      expect(hand!.fingers.index.curl).toBeCloseTo(0.5)
      expect(hand!.fingers.middle.curl).toBeCloseTo(0)
    }
  },
)

it('loses each channel independently', () => {
  const d = scene(1)
  d.leftHand.fill(d.leftHand[0])
  d.rightHand = []
  const solved = solveBodyFrame(observe(d))
  expect(solved.body!.leftArm).not.toBeNull()
  expect(solved.body!.rightArm).toBeNull()
  expect(solved.leftHand!.wrist).toBeNull()
  expect(solved.rightHand).toBeNull()
  d.pose = []
  expect(solveBodyFrame(observe(d)).body).toBeNull()
})

it.each([16 / 9, 9 / 16])(
  'reconstructs diagonal segments of the bent right arm at aspect %s',
  (aspect) => {
    const d = scene(aspect)
    const upper = new Vector3(0.1, 0.15, -0.08),
      lower = new Vector3(-0.03, 0.09, -0.12)
    const offset = (p: (typeof d.pose)[number], v: Vector3) => ({
      x: p.x - v.x / aspect,
      y: p.y - v.y,
      z: p.z + v.z / aspect,
      visibility: 1,
    })
    d.pose[14] = offset(d.pose[12], upper)
    d.pose[16] = offset(d.pose[14], lower)
    d.rightHand[0] = d.pose[16]
    const arm = solveBodyFrame(observe(d)).body!.rightArm!
    const q = new Quaternion(...arm.upper)
    const forearm = new Vector3(1, 0, 0)
      .applyAxisAngle(new Vector3(0, 1, 0), arm.elbowFlex)
      .applyQuaternion(q)
    expect(forearm.distanceTo(lower.normalize())).toBeLessThan(1e-6)
    expect(new Vector3(1, 0, 0).applyQuaternion(q).distanceTo(upper.normalize())).toBeLessThan(1e-6)
  },
)

function shoulders(heading: number, lean: number, offsetX = 0, pinhole = true) {
  const d = scene(1)
  const radians = Math.PI / 180
  const axis = new Vector3(1, 0, 0).applyEuler(new Euler(0, heading * radians, lean * radians, 'YXZ'))
  const focal = 0.5 / Math.tan(63 * radians / 2)
  for (const [index, span] of [[11, 0.2], [12, -0.2]]) {
    const x = span * axis.x, y = span * axis.y, z = -span * axis.z
    d.poseWorld[index] = { x, y, z }
    const scale = focal / (pinhole ? 1 + z : 1)
    d.pose[index] = { x: 0.5 + (offsetX + x) * scale, y: 0.5 + (0.25 + y) * scale, z, visibility: 1 }
  }
  return d
}

function elevation(d: Detection) {
  const q = solveBodyFrame(observe(d)).body!.torso
  const { x, y, z } = new Vector3(1, 0, 0).applyQuaternion(new Quaternion(...q!))
  return Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI
}

it.each([0, 10])('keeps a %s° lean bounded and continuous up to profile under perspective', lean => {
  let previous = elevation(shoulders(0, lean))
  for (let yaw = 0; yaw < 90; yaw++) {
    const angle = elevation(shoulders(yaw, lean))
    expect(Math.abs(angle - lean), `yaw ${yaw}`).toBeLessThan(8)
    expect(Math.abs(angle - previous), `step at ${yaw}`).toBeLessThan(1)
    previous = angle
  }
})

it.each([-120, -90, 90, 120])('rejects a %s° camera-space heading', heading => {
  const d = shoulders(heading, 0)
  if (Math.abs(heading) === 90) d.poseWorld[11].x = d.poseWorld[12].x
  expect(solveBodyFrame(observe(d)).body!.torso).toBeNull()
})

it.each([-0.6, 0.6])('drops only the torso at %s rad of lean', lean => {
  const d = shoulders(0, lean * 180 / Math.PI)
  d.pose[14].z = d.pose[12].z
  for (const poseWorld of [d.poseWorld, []]) {
    const { body } = solveBodyFrame(observe({ ...d, poseWorld }))
    expect(body!.torso).toBeNull()
    expect(body!.leftArm).not.toBeNull()
    expect(body!.rightArm).not.toBeNull()
  }
})

it('keeps a 0.45 rad lean', () => {
  expect(elevation(shoulders(0, 0.45 * 180 / Math.PI))).toBeCloseTo(0.45 * 180 / Math.PI)
})

it('rejects image lean when off-centre perspective hides or reverses the shoulder span', () => {
  for (let yaw = 60; yaw <= 70; yaw++) expect(Math.abs(elevation(shoulders(yaw, 0, 0.45)))).toBeLessThan(8)
})

it('suppresses vertical jitter when the projected shoulder span is almost zero', () => {
  const d = shoulders(65.8, 0, 0.45)
  const jitter = (dy: number) => {
    d.pose[11].y = d.pose[12].y + dy
    return elevation(d)
  }
  expect(Math.abs(jitter(0.005) - jitter(-0.005))).toBeLessThan(1)
})

it('uses world lean for coincident image shoulders and uses image lean without world shoulders', () => {
  const d = shoulders(80, 10, 0, false)
  d.pose[11] = { ...d.pose[12] }
  expect(elevation(d)).toBeCloseTo(10)
  d.poseWorld = []
  d.pose[11].x -= 0.1
  d.pose[11].y += 0.1 * Math.tan(Math.PI / 8)
  expect(elevation(d)).toBeCloseTo(22.5)
})

it.each([
  ['test', 1.9, 2.4, -8.664 - 1, -8.664 + 1], ['test', 3.3, 4.2, 6.650 - 1, 6.650 + 1],
  ['test2', 4.7, 5.3, -Infinity, 5.5], ['test2', 5.7, 6.3, -Infinity, -2],
] as const)('preserves recorded lean on %s from %s to %s seconds', (clip, start, end, min, max) => {
  const angles: number[] = []
  for (const { time, source, pose, poseWorld } of replay(loadFixture(clip))) {
    if (time >= start && time <= end && pose && poseWorld)
      angles.push(elevation({ source, pose, poseWorld, face: [], blendshapes: [], leftHand: [], rightHand: [] }))
  }
  angles.sort((a, b) => a - b)
  const median = (angles[Math.floor((angles.length - 1) / 2)] + angles[Math.floor(angles.length / 2)]) / 2
  expect(median).toBeGreaterThan(min)
  expect(median).toBeLessThan(max)
})

it('limits elbow flexion to 2.6 radians on either side', () => {
  const d = scene(1)
  d.leftHand[0] = d.pose[15] = d.pose[11]
  d.rightHand[0] = d.pose[16] = d.pose[12]
  const body = solveBodyFrame(observe(d)).body!
  expect(body.leftArm!.elbowFlex).toBe(2.6)
  expect(body.rightArm!.elbowFlex).toBe(2.6)
})

it('uses the hand wrist at face height and the pose depth when the pose wrist falls below the image', () => {
  const d = scene(1)
  d.leftHand[0] = { x: 0.6, y: 0.2, z: 0 }
  d.pose[15] = { x: 0.8, y: 1.2, z: -0.1, visibility: 0.1 }
  const arm = solveBodyFrame(observe(d)).body!.leftArm!
  const forearm = new Vector3(-1, 0, 0)
    .applyAxisAngle(new Vector3(0, -1, 0), arm.elbowFlex)
    .applyQuaternion(new Quaternion(...arm.upper))
  expect(forearm.distanceTo(new Vector3(1, 0, -1).normalize())).toBeLessThan(1e-6)
})

it('ignores a wrist guessed on the shoulder while the hand is out of view at the keyboard', () => {
  const d = scene(1)
  d.pose[16] = d.pose[12]
  d.rightHand = []
  const body = solveBodyFrame(observe(d)).body!
  expect(body.rightArm).toBeNull()
  expect(body.leftArm).not.toBeNull()
})

it('follows a detected hand even when the elbow falls below the image', () => {
  const d = scene(1)
  d.pose[13] = { x: 0.7, y: 1.2, z: -0.1, visibility: 0.1 }
  expect(solveBodyFrame(observe(d)).body!.leftArm).not.toBeNull()
})

it.each([[-80, true], [59, true], [61, false]] as const)(
  'accepts a %s° upper arm behind the image plane: %s', (degrees, accepted) => {
    const d = scene(1)
    const { x, y, z } = d.pose[11]
    const angle = degrees * Math.PI / 180
    d.pose[13] = { x: x + 0.2 * Math.cos(angle), y, z: z + 0.2 * Math.sin(angle), visibility: 1 }
    expect(solveBodyFrame(observe(d)).body!.leftArm !== null).toBe(accepted)
  },
)

it.each(['test', 'test2'] as const)('ignores recorded pose wrists in %s when neither hand is detected', clip => {
  let trackedTorsos = 0
  for (const { source, pose, poseWorld } of replay(loadFixture(clip))) {
    const { body } = solveBodyFrame(observe({ source, pose: pose ?? [], poseWorld: poseWorld ?? [],
      leftHand: [], rightHand: [], face: [], blendshapes: [] }))
    if (!body) continue
    trackedTorsos++
    expect(body.leftArm).toBeNull()
    expect(body.rightArm).toBeNull()
  }
  expect(trackedTorsos).toBeGreaterThan(0)
})
