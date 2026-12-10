import {
  VRMLookAtBoneApplier,
  VRMLookAtExpressionApplier,
  type VRM,
  type VRMExpression,
} from '@pixiv/three-vrm'
import type { Object3D } from 'three'
import { boneSign } from './bone-sign'
import { ExpressionRouterCore, type Bindings, type ExpressionFrame, type Face } from './expression-router-core'

export function expressionRig(vrm: VRM) {
  const eyes: Object3D[] = []
  const manager = vrm.expressionManager
  const applier = vrm.lookAt?.applier
  if (applier instanceof VRMLookAtBoneApplier) {
    for (const name of ['leftEye', 'rightEye'] as const) {
      const eye = vrm.humanoid.getNormalizedBoneNode(name)
      if (eye) eyes.push(eye)
    }
  }
  const bound = (map: Record<string, VRMExpression> = {}) =>
    Object.values(map)
      .filter((e) => e.binds.length)
      .map((e) => e.expressionName)
  const bindings: Bindings = {
    presets: bound(manager?.presetExpressionMap),
    customs: bound(manager?.customExpressionMap),
    lookAt: eyes.length
      ? 'bone'
      : applier instanceof VRMLookAtExpressionApplier
        ? 'expression'
        : applier
          ? 'unavailable'
          : 'none',
  }
  return { bindings, eyes }
}

export class ExpressionRouter {
  private readonly expressions: VRMExpression[]
  private readonly pitchSign: number

  constructor(vrm: VRM, private rig = expressionRig(vrm), private core = new ExpressionRouterCore(rig.bindings)) {
    this.pitchSign = boneSign(vrm)
    this.expressions = core.targets.map((target) => vrm.expressionManager!.getExpression(target.name)!)
  }

  get capabilities() {
    return this.core.capabilities
  }

  update(face: Face | null) {
    this.apply(this.core.update(face))
  }

  apply({ weights, gaze }: ExpressionFrame) {
    for (let i = 0; i < weights.length; i++) {
      const weight = weights[i]
      if (weight !== undefined) this.expressions[i].weight = weight
    }
    if (gaze) for (const eye of this.rig.eyes) eye.rotation.set(this.pitchSign * gaze.pitch, gaze.yaw, 0, 'ZYX')
  }
}
