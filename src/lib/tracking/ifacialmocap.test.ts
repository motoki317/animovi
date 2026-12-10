import { Euler, Quaternion, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { landmarkBasisHeadPose } from '../estimation/head-pose'
import { parsePhoneFace } from './ifacialmocap'

const sample = readFileSync(join(import.meta.dirname, '../__fixtures__/ifacialmocap.txt'), 'utf8').trim()
const transforms = '=head#0,0,0,0,0,0|rightEye#0,0,0|leftEye#0,0,0|'
const packet = 'eyeBlink_L&80|' + transforms

it('reads VCam’s sample and all 52 channels independently of packet order', () => {
  const [shapes, pose] = sample.split('=')
  const parsed = parsePhoneFace(sample)!
  expect(parsed.blendshapes).toMatchObject({ mouthUpperUpLeft: 0.11, mouthLeft: 0.01, tongueOut: 0 })
  expect(parsed.gaze.x).toBeCloseTo(-0.020375613)
  expect(parsed.gaze.y).toBeCloseTo(-0.46402508)
  const pairs = shapes
    .split('|')
    .filter(Boolean)
    .reverse()
    .map((field, i) => [field.split('&')[0], (i * 2) % 101] as const)
  expect(pairs).toHaveLength(52)
  for (const separator of ['&', '-']) {
    const face = parsePhoneFace(pairs.map((p) => p.join(separator)).join('|') + '|=' + pose)!
    for (const [name, score] of pairs)
      expect(face.blendshapes[name.replace('_L', 'Left').replace('_R', 'Right')]).toBe(score / 100)
  }
})

it('matches webcam head pose for a combined down, sideways turn and tilt', () => {
  const radians = Math.PI / 180
  const cameraRotation = new Euler(20 * radians, -30 * radians, -10 * radians, 'YXZ')
  const landmarks: Vector3[] = []
  for (const [id, x, y, z] of [
    [33, -4.445859, 2.663991, 3.173422],
    [263, 4.445859, 2.663991, 3.173422],
    [2, 0, -2.089024, 6.058267],
    [10, 0, 8.261778, 4.481535],
  ])
    landmarks[id] = new Vector3(x, y, z).applyEuler(cameraRotation)
  const webcam = landmarkBasisHeadPose.estimate(landmarks)!
  const phone = parsePhoneFace(packet.replace('head#0,0,0', 'head#20,30,10'))!
  expect(new Quaternion(...phone.rotation).angleTo(new Quaternion(...webcam))).toBeLessThan(1e-6)
})

it.each([
  '',
  transforms,
  'jawOpen&50|',
  packet.slice(0, -1),
  packet.replace('0,0,0|leftEye', '0,0|leftEye'),
  ...[
    'missing&0',
    'eyeBlink_L&-1',
    'eyeBlink_L&101',
    'eyeBlink_L&NaN',
    'eyeBlink_L&',
    'eyeBlink_L&0|eyeBlink_L&1',
  ].map((s) => s + '|' + transforms),
  packet.replace('head#0', 'head#NaN'),
  packet.replace('leftEye', 'rightEye'),
])('rejects malformed input: %s', (text) => {
  expect(parsePhoneFace(text)).toBeNull()
})
