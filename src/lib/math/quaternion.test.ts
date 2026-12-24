import { it, expect } from 'vitest'
import * as THREE from 'three'
import { rotationFromTwoPairs, type Quat } from './quaternion'
import type { Vector3 } from './vector'

function rotate(q: Quat, v: Vector3): THREE.Vector3 {
  return new THREE.Vector3(v.x, v.y, v.z).applyQuaternion(new THREE.Quaternion(...q))
}

const uLocal = { x: -1, y: 0, z: 0 }
const nLocal = { x: 0, y: -1, z: 0 }

// The second case is a half turn about Z. Its matrix trace is -1, so it takes
// a non-trace branch of the matrix-to-quaternion conversion.
it.each<{ name: string; q: Quat }>([
  { name: 'a general rotation', q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, -1, 2, 'ZYX')).toArray() },
  { name: 'a half turn', q: [0, 0, 1, 0] },
  { name: 'the identity', q: [0, 0, 0, 1] },
])('maps both local axes onto their world axes for $name', ({ q }) => {
  const uWorld = rotate(q, uLocal)
  const nWorld = rotate(q, nLocal)

  const r = rotationFromTwoPairs(uLocal, nLocal, uWorld, nWorld)

  expect(rotate(r, uLocal).distanceTo(uWorld)).toBeLessThan(1e-9)
  expect(rotate(r, nLocal).distanceTo(nWorld)).toBeLessThan(1e-9)
})
