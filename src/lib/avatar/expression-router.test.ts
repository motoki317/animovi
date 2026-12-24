import { expect, it } from 'vitest'
import { Group, Mesh, Object3D } from 'three'
import {
  VRM,
  VRMExpression,
  VRMExpressionManager,
  VRMExpressionMorphTargetBind,
  VRMHumanoid,
  VRMLookAt,
  VRMLookAtBoneApplier,
  VRMLookAtExpressionApplier,
  VRMLookAtRangeMap,
  VRMRequiredHumanBoneName,
  type VRMHumanBones,
} from '@pixiv/three-vrm'
import { loadFixture } from '../test-utils/tracking-fixture'
import { ExpressionRouter } from './expression-router'

function model(
  names: string[],
  gaze?: 'bone' | 'preset',
  version: '0' | '1' = '1',
  eyes = ['leftEye', 'rightEye'],
) {
  const scene = new Group()
  const bones = Object.fromEntries(
    [...Object.values(VRMRequiredHumanBoneName), ...eyes].map((name) => {
      const node = new Object3D()
      scene.add(node)
      return [name, { node }]
    }),
  ) as VRMHumanBones
  const humanoid = new VRMHumanoid(bones)
  const manager = new VRMExpressionManager()
  const mesh = new Mesh()
  scene.add(mesh)
  mesh.morphTargetInfluences = names.map(() => 0)
  names.forEach((name, index) => {
    const expression = new VRMExpression(name)
    expression.addBind(new VRMExpressionMorphTargetBind({ primitives: [mesh], index, weight: 1 }))
    manager.registerExpression(expression)
  })
  const range = new VRMLookAtRangeMap(90, 0)
  const lookAt =
    gaze &&
    new VRMLookAt(
      humanoid,
      gaze === 'bone'
        ? new VRMLookAtBoneApplier(humanoid, range, range, range, range)
        : new VRMLookAtExpressionApplier(manager, range, range, range, range),
    )
  const vrm = new VRM({
    scene,
    humanoid,
    expressionManager: manager,
    lookAt,
    meta: { metaVersion: version, name: '', authors: [], licenseUrl: '' },
  })
  const router = new ExpressionRouter(vrm)
  function apply(blendshapes: Record<string, number>, x = 0, y = 0) {
    router.update({ blendshapes, gaze: { x, y } })
    vrm.update(1 / 60)
  }
  return {
    apply,
    vrm,
    router,
    manager,
    weight: (name: string) => mesh.morphTargetInfluences![names.indexOf(name)],
  }
}

it('keeps preset blinks alongside EyeWideLeft and leaves blocking emotions alone', () => {
  const m = model(['EyeWideLeft', 'blinkLeft', 'blinkRight', 'happy'])
  m.manager.getExpression('happy')!.overrideBlink = 'block'
  m.apply({ eyeWideLeft: 0.7, eyeBlinkLeft: 0.30, eyeBlinkRight: 0.5, mouthSmileLeft: 1 })
  expect(m.weight('happy')).toBe(0)
  expect(m.weight('EyeWideLeft')).toBe(0.7)
  expect(m.weight('blinkLeft')).toBe(0)
  expect(m.weight('blinkRight')).toBe(1)
  expect(m.router.capabilities).toMatchObject({ perfectSync: 1, presetBlink: true, smilingBlink: false, gaze: 'none' })
})

it('routes each eye independently and dampens squint by corrected blink', () => {
  const m = model(['BlendShape.EYEBLINKLEFT', 'blinkLeft', 'blinkRight', 'blink', 'eyeSquintLeft'])
  m.apply({ eyeBlinkLeft: 0.40, eyeBlinkRight: 1, eyeSquintLeft: 0.8 })
  expect(m.weight('BlendShape.EYEBLINKLEFT')).toBeCloseTo(0.5)
  expect(m.weight('eyeSquintLeft')).toBeCloseTo(0.4)
  expect(m.weight('blinkLeft')).toBe(0)
  expect(m.weight('blinkRight')).toBe(1)
  expect(m.weight('blink')).toBe(0)
})

it('averages the eyes when only the combined blink preset exists', () => {
  const m = model(['blink'])
  m.apply({ eyeBlinkLeft: 0.8, eyeBlinkRight: 0.1 })
  expect(m.weight('blink')).toBe(0.5)
  m.apply({ eyeBlinkLeft: 0.8, eyeBlinkRight: 0.8 })
  expect(m.weight('blink')).toBe(1)
})

it('keeps preset vowels alongside a custom smile, gating and normalizing only the presets', () => {
  const m = model(['MouthSmileLeft', 'aa', 'ou', 'oh', 'ee', 'ih'])
  m.apply({ jawOpen: 0, mouthPucker: 1, mouthFunnel: 1 })
  expect(m.weight('oh') + m.weight('ou')).toBe(0)
  m.apply({ jawOpen: 0.8, mouthPucker: 0.5, mouthFunnel: 1, mouthSmileLeft: 0.9 })
  expect(m.weight('MouthSmileLeft')).toBe(0.9)
  expect(m.weight('aa')).toBeCloseTo(0.4)
  expect(m.weight('ou')).toBeCloseTo(0.2)
  expect(m.weight('oh')).toBeCloseTo(0.4)
  expect(m.weight('ee') + m.weight('ih')).toBe(0)
})

it('passes custom mouth scores unchanged and releases only previously driven expressions', () => {
  const m = model(['jawOpen', 'mouthPucker', 'mouthFunnel', 'aa', 'ou', 'oh', 'browInnerUp', 'angry'])
  m.manager.setValue('angry', 0.6)
  m.apply({ jawOpen: 0.1, mouthPucker: 1, mouthFunnel: 0.8, browInnerUp: 0.7 })
  expect([m.weight('jawOpen'), m.weight('mouthPucker'), m.weight('mouthFunnel')]).toEqual([0.1, 1, 0.8])
  expect(m.weight('aa') + m.weight('ou') + m.weight('oh')).toBe(0)
  m.router.update(null)
  m.vrm.update(0)
  expect(m.weight('browInnerUp')).toBe(0)
  m.manager.setValue('browInnerUp', 0.3)
  m.router.update(null)
  m.vrm.update(0)
  expect(m.weight('browInnerUp')).toBe(0.3)
  expect(m.weight('angry')).toBe(0.6)
})

it.each(['0', '1'] as const)(
  'writes bone gaze with the VRM %s pitch sign instead of eyeLook customs',
  (version) => {
    const m = model(['eyeLookUpLeft'], 'bone', version)
    m.apply({ eyeLookUpLeft: 1 }, 0.6, 0.3)
    m.apply({ eyeLookUpLeft: 1 }, 0.6, 0.3)
    for (const side of ['leftEye', 'rightEye'] as const) {
      const rot = m.vrm.humanoid.getRawBoneNode(side)!.rotation.clone().reorder('ZYX')
      expect(rot.y).toBeCloseTo((0.6 * Math.PI) / 6)
      expect(rot.x).toBeCloseTo(((version === '1' ? -1 : 1) * 0.3 * Math.PI) / 6)
    }
    expect(m.weight('eyeLookUpLeft')).toBe(0)
    expect(m.router.capabilities).toMatchObject({ gaze: 'bone', perfectSync: 0 })
  },
)

it('writes signed preset gaze only for expression lookAt, clearing the opposite direction', () => {
  const m = model(['lookLeft', 'lookRight', 'lookUp', 'lookDown', 'eyeLookInLeft'], 'preset')
  m.apply({}, 0.8, -0.4)
  m.apply({ eyeLookInLeft: 1 }, 0.8, -0.4)
  expect([m.weight('lookLeft'), m.weight('lookDown')]).toEqual([0.8, 0.4])
  m.apply({}, -0.2, 0.7)
  expect([
    m.weight('lookLeft'),
    m.weight('lookRight'),
    m.weight('lookUp'),
    m.weight('lookDown'),
    m.weight('eyeLookInLeft'),
  ]).toEqual([0, 0.2, 0.7, 0, 0])
})

it.each(['bone', 'preset'] as const)(
  'uses eyeLook scores when %s lookAt has no eye bone or look expression to drive',
  (gaze) => {
    const m = model(['eyeLookInLeft'], gaze, '1', [])
    m.apply({ eyeLookInLeft: 0.7 }, 0.8)
    expect(m.weight('eyeLookInLeft')).toBe(0.7)
    expect(m.router.capabilities).toMatchObject({ gaze: 'custom', perfectSync: 1 })
  },
)

it('uses eyeLook scores without lookAt and excludes unbound customs from routing', () => {
  const m = model(['eyeLookInLeft', 'aa'])
  m.manager.registerExpression(new VRMExpression('jawOpen'))
  const router = new ExpressionRouter(m.vrm)
  router.update({ gaze: { x: 0, y: 0 }, blendshapes: { eyeLookInLeft: 0.7, jawOpen: 0.4 } })
  m.vrm.update(0)
  expect([m.weight('eyeLookInLeft'), m.weight('aa')]).toEqual([0.7, 0.4])
  expect(router.capabilities).toMatchObject({ gaze: 'custom', perfectSync: 1 })
})

it('routes all 51 non-neutral MediaPipe channels once, even with a second spelling', () => {
  const { channels } = loadFixture('test')
  const m = model([...channels, 'BlendShape.jawOpen'])
  m.apply(Object.fromEntries(channels.map((name) => [name, 0.5])))
  expect(m.router.capabilities.perfectSync).toBe(51)
  for (const name of channels) {
    if (name === 'jawOpen') expect(m.weight(name) + m.weight('BlendShape.jawOpen')).toBe(0.5)
    else if (name.startsWith('eyeSquint') || name === '_neutral') expect(m.weight(name)).toBe(0)
    else expect(m.weight(name)).toBe(name.startsWith('eyeBlink') ? 1 : 0.5)
  }
})

it('does not take back a missing channel after clearing its last score', () => {
  const m = model(['cheekPuff', 'jawOpen'])
  m.apply({ cheekPuff: 0.5, jawOpen: 0.2 })
  m.apply({ jawOpen: 0.4 })
  expect(m.weight('cheekPuff')).toBe(0)
  m.manager.setValue('cheekPuff', 0.3)
  m.apply({ jawOpen: 0.6 })
  expect([m.weight('cheekPuff'), m.weight('jawOpen')]).toEqual([0.3, 0.6])
})

it('uses the combined preset only for the side without its own route', () => {
  const m = model(['eyeBlinkLeft', 'blink'])
  m.apply({ eyeBlinkLeft: 1, eyeBlinkRight: 0 })
  expect([m.weight('eyeBlinkLeft'), m.weight('blink')]).toEqual([1, 0])
  m.apply({ eyeBlinkLeft: 0, eyeBlinkRight: 1 })
  expect([m.weight('eyeBlinkLeft'), m.weight('blink')]).toEqual([0, 0.5])
})

it.each([
  [0.9, 0.8, 1],
  [0.05, 0.02, 0],
  [0.7, 0.2, 0.5],
])('splits both closed lids by the mean smile (%s, %s)', (mouthSmileLeft, mouthSmileRight, joy) => {
  const m = model(['EyeBlinkLeft', 'blinkRight', 'BlendShape.EYEBLINKSMILELEFT', 'EyeBlinkSmileRight'])
  m.apply({ eyeBlinkLeft: 0.7, eyeBlinkRight: 0.8, mouthSmileLeft, mouthSmileRight })
  for (const name of ['BlendShape.EYEBLINKSMILELEFT', 'EyeBlinkSmileRight']) expect(m.weight(name)).toBeCloseTo(joy)
  for (const name of ['EyeBlinkLeft', 'blinkRight']) expect(m.weight(name)).toBeCloseTo(1 - joy)
  expect(m.router.capabilities).toMatchObject({ smilingBlink: true, perfectSync: 1, presetBlink: true })
  m.router.update(null)
  m.vrm.update(0)
  expect(m.weight('BlendShape.EYEBLINKSMILELEFT') + m.weight('EyeBlinkSmileRight')).toBe(0)
})

it('keeps the combined blink intact when a smiling lid has no per-eye blink route', () => {
  const m = model(['blink', 'EyeBlinkSmileRight'])
  m.apply({ eyeBlinkLeft: 1, eyeBlinkRight: 1, mouthSmileLeft: 1, mouthSmileRight: 1 })
  expect([m.weight('blink'), m.weight('EyeBlinkSmileRight'), m.router.capabilities.smilingBlink]).toEqual([1, 0, false])
})

it('splits only the per-eye route and suppresses squint by the full closure', () => {
  const m = model(['EyeBlinkSmileRight', 'blinkRight', 'eyeSquintRight', 'blink', 'EyeBlinkSmileLeft'])
  m.apply({ eyeBlinkLeft: 1, eyeBlinkRight: 0.4, eyeSquintRight: 0.8, mouthSmileLeft: 1, mouthSmileRight: 1 })
  expect(m.weight('EyeBlinkSmileRight')).toBeCloseTo(0.5)
  expect(m.weight('blink')).toBe(0.5)
  expect(m.weight('EyeBlinkSmileLeft')).toBe(0)
  expect(m.weight('eyeSquintRight')).toBeCloseTo(0.4)
  expect(m.router.capabilities.smilingBlink).toBe(true)
})
