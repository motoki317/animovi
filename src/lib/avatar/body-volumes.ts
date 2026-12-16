import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { type Object3D, SkinnedMesh, Vector3 } from 'three'
import type { Quaternion } from 'three/src/math/Quaternion.js'
import { boneSign } from './bone-sign'

export interface ArmVolumes {
  camera?: Vector3
  head: Vector3
  headRadius: number
  chest: Vector3
  waist: Vector3
  torsoRadius: number
  palm: Vector3
  handRadius: number
  reachError?: number
}

export function bodyVolumes(vrm: VRM) {
  const { humanoid, scene } = vrm
  const pose = humanoid.normalizedRestPose
  if (!pose?.head?.position) return
  const head = humanoid.getRawBoneNode('head')
  if (!head) return
  const sign = boneSign(vrm)
  scene.updateWorldMatrix(true, true)
  const local = scene.matrixWorld.clone().invert()
  const origin = new Vector3().setFromMatrixPosition(head.matrixWorld).applyMatrix4(local)
  const bones = new Set<Object3D>()
  head.traverse(node => bones.add(node))
  // Front depth includes bangs but ignores long hair down the back and wide side accessories.
  let depth = 0
  const point = new Vector3()
  scene.traverse(mesh => {
    if (!(mesh instanceof SkinnedMesh)) return
    const belongs = mesh.skeleton.bones.map(bone => bones.has(bone))
    if (!belongs.includes(true)) return
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    if (!position || !skinIndex || !skinWeight) return
    const transform = local.clone().multiply(mesh.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      let weight = 0
      for (let j = 0; j < skinIndex.itemSize; j++) {
        if (belongs[skinIndex.getComponent(i, j)]) weight += skinWeight.getComponent(i, j)
      }
      if (weight < 0.5) continue
      point.fromBufferAttribute(position, i).applyMatrix4(transform)
      depth = Math.max(depth, sign * (origin.z - point.z))
    }
  })
  if (!(depth > 0)) return
  const offset = (bone: VRMHumanBoneName) => new Vector3(...(pose[bone]?.position ?? [0, 0, 0]))
    .multiply(new Vector3(sign, 1, sign))
  const neck = offset('neck').add(offset('head'))
  const root = offset('hips').add(offset('spine'))
  const trunk = offset('chest').add(offset('upperChest'))
  function arm(side: 'left' | 'right') {
    const shoulder = offset(`${side}Shoulder`).add(offset(`${side}UpperArm`))
    const torsoRadius = Math.abs(shoulder.x)
    // A tall or protruding accessory should not move the entire face forward.
    const headRadius = Math.min(depth, 2 * torsoRadius)
    const palm = offset(`${side}MiddleProximal`)
    // Center on the knuckles so fingertips get clearance without a wrist-sized gap at the palm.
    const handRadius = 0.6 * palm.length() || offset(`${side}Hand`).length() / 3
    // IK assumes straight rest arms. Bound the wrist error from each bone's off-axis translation.
    const error = (v: Vector3) => v.distanceTo(new Vector3((side === 'left' ? -1 : 1) * v.length(), 0, 0))
    const reachError = error(offset(`${side}LowerArm`)) + error(offset(`${side}Hand`))
    const chest = shoulder.clone().negate()
    chest.y = 0
    const waist = trunk.clone().add(shoulder).negate()
    const pivot = neck.clone().sub(shoulder)
    return (spine: Quaternion, headRotation: Quaternion, wrist?: Quaternion, camera?: Vector3): ArmVolumes => ({
      camera: camera?.clone().add(waist.clone().applyQuaternion(spine)),
      // The pivot sits near the jaw, below the center of the face.
      head: new Vector3(0, headRadius * 0.75, 0).applyQuaternion(headRotation).add(pivot.clone().applyQuaternion(spine)),
      headRadius,
      chest: chest.clone().applyQuaternion(spine), waist: waist.clone().applyQuaternion(spine), torsoRadius,
      palm: wrist ? palm.clone().applyQuaternion(wrist) : new Vector3(), handRadius, reachError,
    })
  }
  return {
    left: arm('left'), right: arm('right'),
    // Both VRM versions face +Z in the scene, opposite the solver.
    fromSpine: (camera: Vector3) => new Vector3(-camera.x, camera.y, -camera.z).sub(root),
  }
}

export type BodyVolumes = ReturnType<typeof bodyVolumes>
