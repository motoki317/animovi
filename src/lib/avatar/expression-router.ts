import {
  VRMLookAtBoneApplier,
  VRMLookAtExpressionApplier,
  type VRM,
  type VRMExpression,
} from '@pixiv/three-vrm'
import { MathUtils, type Object3D } from 'three'
import { boneSign } from './bone-sign'
import type { FaceFrame } from '../solver/face-frame'

type Face = Pick<NonNullable<FaceFrame['face']>, 'blendshapes' | 'gaze'>
const blinkRange = { open: 0.3, closed: 0.5 }
function blink(raw: number | undefined) {
  return raw === undefined
    ? undefined
    : MathUtils.clamp(MathUtils.inverseLerp(blinkRange.open, blinkRange.closed, raw), 0, 1)
}

function joy(face: Face) {
  // Mouth smile separates laughs from neutral blinks; eye squint is high in both.
  const mean = ((face.blendshapes.mouthSmileLeft ?? 0) + (face.blendshapes.mouthSmileRight ?? 0)) / 2
  return MathUtils.clamp(MathUtils.inverseLerp(0.3, 0.6, mean), 0, 1)
}

const sides = ['Left', 'Right'] as const
const channels = [
  'browInnerUp',
  'cheekPuff',
  'jawForward',
  'jawOpen',
  'mouthClose',
  'mouthFunnel',
  'mouthPucker',
  'mouthRollLower',
  'mouthRollUpper',
  'mouthShrugLower',
  'mouthShrugUpper',
  ...[
    'browDown',
    'browOuterUp',
    'cheekSquint',
    'eyeBlink',
    'eyeLookDown',
    'eyeLookIn',
    'eyeLookOut',
    'eyeLookUp',
    'eyeSquint',
    'eyeWide',
    'jaw',
    'mouth',
    'mouthDimple',
    'mouthFrown',
    'mouthLowerDown',
    'mouthPress',
    'mouthSmile',
    'mouthStretch',
    'mouthUpperUp',
    'noseSneer',
  ].flatMap((stem) => sides.map((side) => stem + side)),
]

type RouteKind = 'custom' | 'customGaze' | 'smilingBlink' | 'presetBlink' | 'presetVowel' | 'presetGaze'

interface Route {
  expression: VRMExpression
  read(face: Face, left: number | undefined, right: number | undefined): number | undefined
  kind: RouteKind
  weight?: number
  active?: boolean
}

export class ExpressionRouter {
  readonly capabilities
  private readonly routes: Route[] = []
  private readonly eyes: Object3D[] = []
  private readonly pitchSign: number
  private eyesActive = false

  constructor(vrm: VRM) {
    const manager = vrm.expressionManager
    const custom = new Map(
      Object.values(manager?.customExpressionMap ?? {})
        .filter((e) => e.binds.length)
        .map((e) => [e.expressionName.toLowerCase().replace(/^blendshape\./, ''), e]),
    )
    const preset = (name: string) => {
      const e = manager?.getExpression(name)
      return e?.binds.length ? e : undefined
    }
    const applier = vrm.lookAt?.applier
    this.pitchSign = boneSign(vrm)
    if (applier instanceof VRMLookAtBoneApplier) {
      for (const name of ['leftEye', 'rightEye'] as const) {
        const eye = vrm.humanoid.getNormalizedBoneNode(name)
        if (eye) this.eyes.push(eye)
      }
    }
    const add = (expression: VRMExpression, kind: RouteKind, read: Route['read']) => {
      this.routes.push({ expression, kind, read })
    }
    const combinedSides = new Set<string>()
    for (const channel of channels) {
      const eyeLook = channel.startsWith('eyeLook')
      if (eyeLook && applier) continue
      const leftSide = channel.endsWith('Left')
      const match = custom.get(channel.toLowerCase())
      if (channel.startsWith('eyeBlink')) {
        const target = match ?? preset(leftSide ? 'blinkLeft' : 'blinkRight')
        if (!target) {
          combinedSides.add(channel)
          continue
        }
        const smile = custom.get(leftSide ? 'eyeblinksmileleft' : 'eyeblinksmileright')
        add(target, match ? 'custom' : 'presetBlink', (f, l, r) => {
          const b = leftSide ? l : r
          return smile && b !== undefined ? b * (1 - joy(f)) : b
        })
        if (smile) add(smile, 'smilingBlink', (f, l, r) => {
          const b = leftSide ? l : r
          return b === undefined ? undefined : b * joy(f)
        })
        continue
      }
      let read: Route['read'] = (f) => f.blendshapes[channel]
      if (channel.startsWith('eyeSquint'))
        read = (f, l, r) => {
          const raw = f.blendshapes[channel]
          return raw === undefined ? undefined : raw * (1 - ((leftSide ? l : r) ?? 0))
        }
      if (match) {
        add(match, eyeLook ? 'customGaze' : 'custom', read)
      } else {
        const vowel = { jawOpen: 'aa', mouthPucker: 'ou', mouthFunnel: 'oh' }[channel]
        const target = vowel && preset(vowel)
        if (target)
          add(target, 'presetVowel', (f) => {
            const raw = f.blendshapes[channel]
            return raw === undefined ? undefined : raw * (vowel === 'aa' ? 1 : (f.blendshapes.jawOpen ?? 0))
          })
      }
    }
    const both = preset('blink')
    if (both && combinedSides.size) {
      const left = combinedSides.has('eyeBlinkLeft'),
        right = combinedSides.has('eyeBlinkRight')
      add(both, 'presetBlink', (_, l, r) => {
        const a = left ? l : undefined,
          b = right ? r : undefined
        return a === undefined && b === undefined ? undefined : ((a ?? 0) + (b ?? 0)) / 2
      })
    }
    if (applier instanceof VRMLookAtExpressionApplier) {
      for (const [name, axis, sign] of [
        ['lookLeft', 'x', 1],
        ['lookRight', 'x', -1],
        ['lookUp', 'y', 1],
        ['lookDown', 'y', -1],
      ] as const) {
        const e = preset(name)
        if (e) add(e, 'presetGaze', (f) => Math.max(0, sign * f.gaze[axis]))
      }
    }
    const kinds = this.routes.map((r) => r.kind)
    this.capabilities = {
      perfectSync: kinds.filter((k) => k === 'custom' || k === 'customGaze').length,
      presetBlink: kinds.includes('presetBlink'),
      presetMouth: kinds.includes('presetVowel'),
      smilingBlink: kinds.includes('smilingBlink'),
      gaze: this.eyes.length
        ? 'bone'
        : kinds.includes('presetGaze')
          ? 'preset'
          : kinds.includes('customGaze')
            ? 'custom'
            : 'none',
    } as const
  }

  update(face: Face | null) {
    const left = blink(face?.blendshapes.eyeBlinkLeft),
      right = blink(face?.blendshapes.eyeBlinkRight)
    let vowelSum = 0
    for (const route of this.routes) {
      route.weight = face ? route.read(face, left, right) : undefined
      if (route.kind === 'presetVowel') vowelSum += route.weight ?? 0
    }
    for (const route of this.routes) {
      if (route.weight !== undefined) {
        route.expression.weight = route.weight / (route.kind === 'presetVowel' ? Math.max(1, vowelSum) : 1)
        route.active = true
      } else if (route.active) {
        route.expression.weight = 0
        route.active = false
      }
    }
    if (face || this.eyesActive) {
      const gain = Math.PI / 6
      for (const eye of this.eyes)
        eye.rotation.set(this.pitchSign * (face?.gaze.y ?? 0) * gain, (face?.gaze.x ?? 0) * gain, 0, 'ZYX')
      this.eyesActive = !!face
    }
  }
}
