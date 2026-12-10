import {
  VRMLookAtBoneApplier,
  VRMLookAtExpressionApplier,
  type VRM,
  type VRMExpression,
} from '@pixiv/three-vrm'
import type { Object3D } from 'three'
import { boneSign } from './bone-sign'
import { ExpressionRouterCore, type Face } from './expression-router-core'

export class ExpressionRouter {
  private readonly core: ExpressionRouterCore
  private readonly expressions: VRMExpression[]
  private readonly eyes: Object3D[] = []
  private readonly pitchSign: number

  constructor(vrm: VRM) {
    const manager = vrm.expressionManager
    const applier = vrm.lookAt?.applier
    this.pitchSign = boneSign(vrm)
    if (applier instanceof VRMLookAtBoneApplier) {
      for (const name of ['leftEye', 'rightEye'] as const) {
        const eye = vrm.humanoid.getNormalizedBoneNode(name)
        if (eye) this.eyes.push(eye)
      }
    }
    const bound = (map: Record<string, VRMExpression> = {}) =>
      Object.values(map)
        .filter((e) => e.binds.length)
        .map((e) => e.expressionName)
    this.core = new ExpressionRouterCore({
      presets: bound(manager?.presetExpressionMap),
      customs: bound(manager?.customExpressionMap),
      lookAt: this.eyes.length
        ? 'bone'
        : applier instanceof VRMLookAtExpressionApplier
          ? 'expression'
          : applier
            ? 'unavailable'
            : 'none',
    })
    this.expressions = this.core.targets.map((target) => manager!.getExpression(target.name)!)
  }

  get capabilities() {
    return this.core.capabilities
  }

  update(face: Face | null) {
    const { weights, gaze } = this.core.update(face)
    for (let i = 0; i < weights.length; i++) {
      const weight = weights[i]
      if (weight !== undefined) this.expressions[i].weight = weight
    }
    if (gaze) for (const eye of this.eyes) eye.rotation.set(this.pitchSign * gaze.pitch, gaze.yaw, 0, 'ZYX')
  }
}
