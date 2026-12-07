import type { VRM } from '@pixiv/three-vrm'

// Solver axes match VRM 0.x before rotateVRM0. VRM 1.x faces the opposite way,
// so conjugating by a half-turn about Y negates the quaternion's X and Z at the write.
export function boneSign(vrm: VRM) {
  return vrm.meta.metaVersion === '1' ? -1 : 1
}
