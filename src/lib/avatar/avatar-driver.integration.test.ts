import raised from '../__fixtures__/raised-hand.json'
import { replayFingerprint } from '../test-utils/replay-fingerprint'
import { describe, it, expect, vi } from 'vitest'
import { loadFixture, replay } from '../test-utils/tracking-fixture'
import { TrackingPipeline } from '../tracking/pipeline'
import { LandmarkerSession } from '../mediapipe/landmarker-session'
import * as THREE from 'three'
import {
  VRMExpression,
  VRMExpressionManager,
  VRMExpressionMorphTargetBind,
  VRMHumanoid,
  VRMLookAt,
  VRMLookAtBoneApplier,
  VRMLookAtRangeMap,
  VRM,
  VRMUtils,
} from '@pixiv/three-vrm'
import type { VRMHumanBoneName, VRMHumanBones } from '@pixiv/three-vrm'
import { CameraRig } from '../camera/camera-rig'
import { AvatarDriver } from './avatar-driver'
import { TrackingFrameBuffer } from '../tracking/frame-buffer'
import { solveFaceFrame } from '../solver/face-frame'
import { solveBodyFrame } from '../solver/body-frame'
import { observe } from '../estimation/observation'
import type { Detection } from '../mediapipe/landmarker-session'
import {
  T_POSE,
  ARMS_FORWARD,
  ARMS_DOWN,
  ARMS_UP,
  ELBOWS_BENT,
  createArmFixture,
  type PoseFixture,
} from '../__fixtures__/pose-fixtures'

const LEFT_ARM_UP: PoseFixture = {
  name: 'Left Arm Up (palm at camera)',
  landmarks: createArmFixture({
    leftShoulder: { x: 0.65, y: 0.3, z: 0 },
    leftElbow: { x: 0.62, y: 0.15, z: -0.05 },
    leftWrist: { x: 0.6, y: 0.02, z: -0.1 },
    rightShoulder: { x: 0.35, y: 0.3, z: 0 },
    rightElbow: { x: 0.35, y: 0.5, z: 0 },
    rightWrist: { x: 0.35, y: 0.7, z: 0 },
  }),
}

const FIXTURES: PoseFixture[] = [T_POSE, ARMS_FORWARD, ARMS_DOWN, ARMS_UP, ELBOWS_BENT, LEFT_ARM_UP]

function buildProceduralVRM(metaVersion: '0' | '1', names = ['blinkLeft', 'blinkRight'], eyes = true) {
  const scene = new THREE.Group()
  const raw: Partial<Record<VRMHumanBoneName, THREE.Object3D>> = {}
  function bone(name: VRMHumanBoneName, parent: THREE.Object3D, x: number, y: number, z: number) {
    const node = new THREE.Object3D()
    node.position.set(x, y, z)
    parent.add(node)
    raw[name] = node
    return node
  }
  const hips = bone('hips', scene, 0, 1, 0)
  const spine = bone('spine', hips, 0, 0.2, 0)
  const head = bone('head', spine, 0, 0.5, 0)
  const forward = metaVersion === '0' ? -1 : 1
  for (const side of ['left', 'right'] as const) {
    const sign = side === 'left' ? forward : -forward
    if (eyes) bone(`${side}Eye`, head, sign * 0.04, 0.06, forward * 0.08)
    const shoulder = bone(`${side}Shoulder`, spine, sign * 0.18, 0.15, 0)
    const upper = bone(`${side}UpperArm`, shoulder, sign * 0.05, 0, 0)
    const lower = bone(`${side}LowerArm`, upper, sign * 0.27, 0, 0)
    const hand = bone(`${side}Hand`, lower, sign * 0.25, 0, 0)
    bone(`${side}LittleProximal`, hand, sign * 0.04, 0, 0)
    bone(`${side}ThumbMetacarpal`, hand, sign * 0.03, 0, 0)
    const thigh = bone(`${side}UpperLeg`, hips, sign * 0.1, -0.05, 0)
    const shin = bone(`${side}LowerLeg`, thigh, 0, -0.4, 0)
    bone(`${side}Foot`, shin, 0, -0.4, 0.1)
  }
  scene.updateMatrixWorld(true)
  const humanoid = new VRMHumanoid(
    Object.fromEntries(Object.entries(raw).map(([name, node]) => [name, { node }])) as VRMHumanBones,
  )
  scene.add(humanoid.normalizedHumanBonesRoot)

  const expressionManager = new VRMExpressionManager()
  const mesh = new THREE.Mesh()
  mesh.morphTargetInfluences = names.map(() => 0)
  for (const [index, name] of names.entries()) {
    const e = new VRMExpression(name)
    e.addBind(new VRMExpressionMorphTargetBind({ primitives: [mesh], index, weight: 1 }))
    expressionManager.registerExpression(e)
  }
  const range = new VRMLookAtRangeMap(90, 0)
  const lookAt = new VRMLookAt(humanoid, new VRMLookAtBoneApplier(humanoid, range, range, range, range))
  const vrm = new VRM({
    meta: { metaVersion, name: '', authors: [], licenseUrl: '' },
    humanoid,
    scene,
    expressionManager,
    lookAt,
  })
  VRMUtils.rotateVRM0(vrm)
  scene.updateMatrixWorld(true)

  return { vrm, scene, node: (name: VRMHumanBoneName) => humanoid.getRawBoneNode(name)! }
}

function runPipeline(fixture: PoseFixture, version: '0' | '1') {
  const { vrm, node } = buildProceduralVRM(version)
  drive(vrm, { ...neutralLandmarks(), pose: fixture.landmarks })
  return (['left', 'right'] as const).map((side) => {
    const handWorld = node(`${side}Hand`).getWorldPosition(new THREE.Vector3())
    return { side, handWorld }
  })
}

describe('procedural VRMHumanoid: rest pose sanity', () => {
  for (const metaVersion of ['0', '1'] as const) {
    it(`VRM ${metaVersion}.x: a wrist aimed at the jaw clears the head mesh toward the camera`, () => {
      const { vrm, scene, node } = buildProceduralVRM(metaVersion)
      const mesh = new THREE.SkinnedMesh()
      const front = metaVersion === '0' ? -0.1 : 0.1
      mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.7, front], 3))
      mesh.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4))
      mesh.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0], 4))
      const hair = new THREE.Bone()
      node('head').add(hair)
      mesh.bind(new THREE.Skeleton([hair]))
      scene.add(mesh)
      const buffer = new TrackingFrameBuffer(), driver = new AvatarDriver(vrm, buffer, 0)
      const e = envelope({ ...neutralLandmarks(), pose: T_POSE.landmarks })
      e.frame.body!.rightArm = {
        width: 0.52 / 1.55, visibility: 1,
        elbow: { x: -0.14, y: 0.16, z: 0 }, hand: { x: -0.23, y: 0.35, z: 0 },
      }
      buffer.publish(e)
      driver.update(0, 0.03, new THREE.Quaternion())
      vrm.update(0.03)
      const wrist = node('rightHand').getWorldPosition(new THREE.Vector3())
      expect(wrist.z).toBeGreaterThan(Math.abs(front))
    })

    it(`VRM ${metaVersion}.x: leftHand at world +X, rightHand at world -X after rotateVRM0`, () => {
      const { node } = buildProceduralVRM(metaVersion)
      expect(node('leftHand').getWorldPosition(new THREE.Vector3()).x).toBeGreaterThan(0)
      expect(node('rightHand').getWorldPosition(new THREE.Vector3()).x).toBeLessThan(0)
    })
  }
})

describe('Real-VRM cross-version: VRM 0.x vs 1.x should produce identical world wrist positions', () => {
  for (const fixture of FIXTURES) {
    it(`${fixture.name}: world positions match across versions`, () => {
      const v0 = runPipeline(fixture, '0')
      const v1 = runPipeline(fixture, '1')

      for (let i = 0; i < v0.length; i++) {
        expect(v0[i].handWorld.distanceTo(v1[i].handWorld), `${v0[i].side} hand`).toBeLessThan(1e-6)
      }
    })
  }
})

function neutralLandmarks(): Detection {
  const face = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }))
  for (const [outer, inner, upper, lower, iris, x] of [
    [33, 133, 159, 145, 468, 0.37],
    [263, 362, 386, 374, 473, 0.63],
  ]) {
    face[outer] = { x: x < 0.5 ? x - 0.05 : x + 0.05, y: 0.42, z: 0 }
    face[inner] = { x: x < 0.5 ? x + 0.05 : x - 0.05, y: 0.42, z: 0 }
    face[upper] = { x, y: 0.4, z: 0 }
    face[lower] = { x, y: 0.44, z: 0 }
    face[iris] = { x, y: 0.42, z: 0 }
  }
  face[2] = { x: 0.5, y: 0.55, z: -0.1 }
  face[10] = { x: 0.5, y: 0.55 - 0.02 * 10.350802, z: -0.1 + 0.02 * 1.576732 }
  return {
    source: { width: 512, height: 512 },
    face,
    pose: [],
    poseWorld: [],
    leftHand: [],
    rightHand: [],
    blendshapes: [],
  }
}

function envelope(d: Detection, timestamp = 0) {
  const detection = {
    ...d,
    // The square, orthographic pose fixtures preserve world shoulder deltas in image x and z.
    poseWorld: d.poseWorld.length ? d.poseWorld : d.pose,
  }
  const obs = observe(detection)
  return {
    sessionId: 1,
    seq: timestamp,
    streamEpoch: 1,
    timings: {},
    counts: {
      face: d.face.length,
      pose: d.pose.length,
      leftHand: detection.leftHand.length,
      rightHand: detection.rightHand.length,
    },
    frame: { ...solveFaceFrame(obs), ...solveBodyFrame(obs), source: d.source, timestamp, view: null },
  }
}
function drive(vrm: VRM, d: Detection, orbit = new THREE.Quaternion()) {
  const buffer = new TrackingFrameBuffer()
  const driver = new AvatarDriver(vrm, buffer, 0)
  buffer.publish(envelope(d))
  for (let i = 0; i < 2; i++) {
    driver.update(i * 16, 1 / 60, orbit)
    vrm.update(1 / 60)
  }
}
function rotateFace(d: Detection, x: number, y: number, z: number) {
  d.face = d.face.map((p) => {
    const v = new THREE.Vector3(p.x - 0.5, 0.5 - p.y, -p.z).applyEuler(new THREE.Euler(x, y, z))
    return { x: 0.5 + v.x, y: 0.5 - v.y, z: -v.z }
  })
}
type DirectionReadout =
  | 'headForwardX'
  | 'spineForwardX'
  | 'spineUpX'
  | 'headUpX'
  | 'eyesForwardX'
  | 'headForwardY'
  | 'eyesForwardY'
const SAME_SIDE_MOTIONS: Array<{
  name: string
  move: (landmarks: Detection) => void
  readout: DirectionReadout | 'leftArm' | 'leftBlink'
  sign?: number
}> = [
  {
    name: 'turns their head right',
    move: (d) => rotateFace(d, 0, -0.4, 0),
    readout: 'headForwardX',
    sign: -1,
  },
  {
    name: 'turns their body right (world landmarks)',
    move: (landmarks) => {
      landmarks.pose = structuredClone(T_POSE.landmarks)
      landmarks.poseWorld = structuredClone(T_POSE.landmarks)
      landmarks.poseWorld[11] = { x: 0.16, y: 0, z: -0.1 }
      landmarks.poseWorld[12] = { x: -0.16, y: 0, z: 0.1 }
    },
    readout: 'spineForwardX',
    sign: -1,
  },
  {
    name: 'turns their body right (right shoulder farther from the camera)',
    move: (landmarks) => {
      landmarks.pose = structuredClone(T_POSE.landmarks)
      landmarks.pose[11].z = -0.05
      landmarks.pose[12].z = 0.05
    },
    readout: 'spineForwardX',
    sign: -1,
  },
  {
    name: 'leans right',
    move: (landmarks) => {
      landmarks.pose = structuredClone(T_POSE.landmarks)
      landmarks.pose[11].y = 0.25
      landmarks.pose[12].y = 0.35
    },
    readout: 'spineUpX',
    sign: -1,
  },
  { name: 'tilts their head right', move: (d) => rotateFace(d, 0, 0, 0.4), readout: 'headUpX', sign: -1 },
  {
    name: 'looks right',
    move: ({ face }) => {
      face[468].x -= 0.03
      face[473].x -= 0.03
    },
    readout: 'eyesForwardX',
    sign: -1,
  },
  {
    name: 'tilts their head back',
    move: (d) => rotateFace(d, -0.4, 0, 0),
    readout: 'headForwardY',
    sign: 1,
  },
  {
    name: 'looks up',
    move: ({ face }) => {
      face[468].y -= 0.01
      face[473].y -= 0.01
    },
    readout: 'eyesForwardY',
    sign: 1,
  },
  {
    name: 'raises their left arm',
    move: (landmarks) => {
      landmarks.pose = structuredClone(LEFT_ARM_UP.landmarks)
    },
    readout: 'leftArm',
  },
  {
    name: 'closes their left eye',
    move: (d) => {
      d.blendshapes.push({ categoryName: 'eyeBlinkLeft', score: 1, displayName: '', index: 0 })
    },
    readout: 'leftBlink',
  },
]

describe.each(['0', '1'] as const)('Same-side landmarks → world space: VRM %s.x', (metaVersion) => {
  it.each(SAME_SIDE_MOTIONS)('user $name', ({ move, readout, sign }) => {
    const { vrm, scene, node } = buildProceduralVRM(metaVersion)
    const landmarks = neutralLandmarks()
    move(landmarks)
    drive(vrm, landmarks)
    scene.updateMatrixWorld(true)

    const forward = (bone: THREE.Object3D) =>
      new THREE.Vector3(0, 0, metaVersion === '0' ? -1 : 1).applyQuaternion(
        bone.getWorldQuaternion(new THREE.Quaternion()),
      )
    const up = (bone: THREE.Object3D) =>
      new THREE.Vector3(0, 1, 0).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()))
    const directions: Record<DirectionReadout, number[]> = {
      headForwardX: [forward(node('head')).x],
      spineForwardX: [forward(node('spine')).x],
      spineUpX: [up(node('spine')).x],
      headUpX: [up(node('head')).x],
      eyesForwardX: [forward(node('leftEye')).x, forward(node('rightEye')).x],
      headForwardY: [forward(node('head')).y],
      eyesForwardY: [forward(node('leftEye')).y, forward(node('rightEye')).y],
    }
    if (readout === 'leftArm') {
      const left = node('leftHand').getWorldPosition(new THREE.Vector3())
      const right = node('rightHand').getWorldPosition(new THREE.Vector3())
      expect(left.x).toBeGreaterThan(0)
      expect(left.y).toBeGreaterThan(node('leftUpperArm').getWorldPosition(new THREE.Vector3()).y)
      expect(right.y).toBeLessThan(node('rightUpperArm').getWorldPosition(new THREE.Vector3()).y)
    } else if (readout === 'leftBlink') {
      expect(vrm.expressionManager!.getValue('blinkLeft')).toBe(1)
      expect(vrm.expressionManager!.getValue('blinkRight')).toBe(0)
    } else {
      for (const component of directions[readout]) expect(component * sign!).toBeGreaterThan(0.1)
    }
  })
})

describe.each(['0', '1'] as const)('render-rate retargeting on VRM %s', (version) => {
  it('does not turn a head translated across the image', () => {
    const { vrm, node } = buildProceduralVRM(version)
    const rest = node('head').getWorldQuaternion(new THREE.Quaternion())
    const d = neutralLandmarks()
    d.face.forEach((p) => (p.x += 0.18))
    drive(vrm, d)
    expect(node('head').getWorldQuaternion(new THREE.Quaternion()).angleTo(rest)).toBeLessThan(1e-6)
  })

  it('compares unfiltered and applied rotations in the same local frame', () => {
    const { vrm } = buildProceduralVRM(version)
    const buffer = new TrackingFrameBuffer(), driver = new AvatarDriver(vrm, buffer, 0.5)
    const e = envelope({ ...neutralLandmarks(), pose: T_POSE.landmarks })
    const turned = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 40 * Math.PI / 180, 0.1, 'YXZ')).toArray()
    e.frame.face!.rotation = e.frame.body!.torso = turned
    buffer.publish(e)
    for (let i = 0; i < 16; i++) driver.update(30 * i, 0.03, new THREE.Quaternion())
    for (const key of ['spine', 'head', 'leftUpperArm']) {
      const { raw, applied } = driver.snapshot[key]
      for (const axis of ['x', 'y', 'z'] as const) expect(raw[axis]).toBeCloseTo(applied[axis], 3)
    }
  })

  it('keeps an observed wrist aligned with an unobserved arm', () => {
    const { vrm, node } = buildProceduralVRM(version)
    const buffer = new TrackingFrameBuffer(), driver = new AvatarDriver(vrm, buffer, 0)
    const e = envelope(neutralLandmarks())
    const finger = { curl: 1, spread: 0 }
    e.frame.leftHand = {
      wrist: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2).toArray(),
      fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger },
    }
    buffer.publish(e)
    driver.update(0, 0.03, new THREE.Quaternion())
    vrm.update(0.03)
    expect(node('leftHand').getWorldQuaternion(new THREE.Quaternion())
      .angleTo(node('leftLowerArm').getWorldQuaternion(new THREE.Quaternion()))).toBeLessThan(1e-6)
    expect(Math.abs(node('leftLittleProximal').rotation.z)).toBeGreaterThan(1)
  })

  it('applies half the heading while preserving body-frame lean', () => {
    const { vrm } = buildProceduralVRM(version)
    const d = neutralLandmarks()
    d.pose = T_POSE.landmarks
    const e = envelope(d)
    const rad = THREE.MathUtils.degToRad
    e.frame.body!.torso = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rad(80), rad(10), 'YXZ')).toArray()
    const buffer = new TrackingFrameBuffer()
    buffer.publish(e)
    const driver = new AvatarDriver(vrm, buffer, 0)
    driver.update(0, 1 / 60, new THREE.Quaternion())
    vrm.update(1 / 60)
    const expected = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rad(40), rad(version === '0' ? 10 : -10), 'YXZ'))
    expect(vrm.humanoid.getNormalizedBoneNode('spine')!.quaternion.angleTo(expected)).toBeLessThan(1e-6)
  })

  it.each([[30, 45, 30], [90, 90, 30], [120, 90, 30], [-35, 140, -30]])('removes a %s° orbit from a %s° base polar angle at %s° elevation', (azimuth, polar, elevation) => {
    const { vrm, node } = buildProceduralVRM(version)
    const d = neutralLandmarks()
    d.pose = structuredClone(T_POSE.landmarks)
    const base = new THREE.Spherical(1, THREE.MathUtils.degToRad(polar), Math.PI / 2)
    const render = new THREE.Spherical(
      1,
      THREE.MathUtils.clamp(base.phi - THREE.MathUtils.degToRad(elevation), 0.1 * Math.PI, 0.9 * Math.PI),
      base.theta + THREE.MathUtils.degToRad(azimuth),
    )
    const az = render.theta - base.theta,
      el = base.phi - render.phi
    // Project the still subject into the physical camera, independent of solver axes.
    const camera = new THREE.PerspectiveCamera()
    camera.position.setFromSphericalCoords(4, Math.PI / 2 - el, az)
    camera.lookAt(0, 0, 0)
    const project = (p: Detection['face'][number]) => {
      const v = camera.worldToLocal(new THREE.Vector3(p.x - 0.5, 0.5 - p.y, -p.z))
      return { x: 0.5 + v.x, y: 0.5 - v.y, z: -v.z - 4, visibility: 1 }
    }
    d.face = d.face.map(project)
    d.pose = d.pose.map(project)
    d.poseWorld = d.pose
    const watched = [node('spine'), node('head')]
    const rest = watched.map((b) => b.getWorldQuaternion(new THREE.Quaternion()))
    const rig = new CameraRig(
      document.createElement('canvas'),
      () => ({ distance: 4, offset: [0, 0, 0], azimuth: base.theta, polar: base.phi }),
      () => {}, () => {},
    )
    rig.setMetrics({ unit: 1, anchor: new THREE.Vector3() })
    const applied = rig.compose({ k: 1, x: 0, y: 0,
      azimuth: THREE.MathUtils.degToRad(azimuth), elevation: THREE.MathUtils.degToRad(elevation),
    })
    expect(applied.camera.position.distanceTo(new THREE.Vector3().setFromSpherical(render).multiplyScalar(4))).toBeLessThan(1e-6)
    drive(vrm, d, applied.C)
    expect(rig.compose().C.angleTo(new THREE.Quaternion())).toBeLessThan(1e-6)
    rig.dispose()
    watched.forEach((b, i) =>
      expect(b.getWorldQuaternion(new THREE.Quaternion()).angleTo(rest[i])).toBeLessThan(1e-6),
    )
  })
})

describe.each(['0', '1'] as const)('held observations on VRM %s', (version) => {
  it('rests unseen arms down, and rests a tracked arm once its pose wrist leaves the image', () => {
    const { vrm, node } = buildProceduralVRM(version)
    const buffer = new TrackingFrameBuffer(), driver = new AvatarDriver(vrm, buffer, 0)
    const tick = (now: number, downAngle: number) => {
      driver.update(now, 1 / 60, new THREE.Quaternion())
      vrm.update(1 / 60)
      for (const side of ['left', 'right'] as const) {
        const hand = node(`${side}Hand`).getWorldPosition(new THREE.Vector3())
        const shoulder = node(`${side}UpperArm`).getWorldPosition(new THREE.Vector3())
        expect(hand.sub(shoulder).normalize().y).toBeCloseTo(-Math.sin(downAngle))
      }
    }
    tick(0, Math.PI / 2.5)
    buffer.publish(envelope({ ...neutralLandmarks(), pose: T_POSE.landmarks }, 100))
    tick(100, 0)
    const pose = structuredClone(T_POSE.landmarks)
    pose[15].x = 1.1
    pose[16].x = -0.1
    const lost = envelope({ ...neutralLandmarks(), pose }, 200)
    lost.frame.body!.torso = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.25).toArray()
    buffer.publish(lost)
    tick(600, 0)
    buffer.publish({ ...lost, seq: 601, frame: { ...lost.frame, timestamp: 601 } })
    tick(601, Math.PI / 2.5)
  })

  it.each(['left', 'right'] as const)('rolls the bent %s forearm, not the wrist, through pronation', (side) => {
    const { vrm, node } = buildProceduralVRM(version)
    const buffer = new TrackingFrameBuffer(), driver = new AvatarDriver(vrm, buffer, 0)
    const sample = (time: number, wrist?: THREE.Quaternion, tracked = true) => {
      const e = envelope({ ...neutralLandmarks(), pose: ELBOWS_BENT.landmarks }, time)
      if (!tracked) e.frame.body![`${side}Arm`] = null
      const finger = { curl: 0, spread: 0 }
      if (wrist) e.frame[`${side}Hand`] = {
        wrist: wrist.toArray(), fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger },
      }
      buffer.publish(e)
      driver.update(time, 1 / 30, new THREE.Quaternion(), { handTracking: false })
      vrm.update(1 / 30)
    }
    sample(0)
    const lower = node(`${side}LowerArm`)
    const bent = lower.quaternion.clone()
    expect(bent.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.3)
    const solver = new THREE.Quaternion(0, 1, 0, 0)
    const forearm = solver.clone().multiply(lower.getWorldQuaternion(new THREE.Quaternion()))
    if (version === '1') forearm.multiply(solver)
    const angle = (side === 'left' ? -1 : 1) * Math.PI / 3
    const roll = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a)
    sample(100, forearm.multiply(roll(angle)))
    const expected = bent.multiply(roll(version === '0' ? angle : -angle))
    const expectRolled = () => {
      expect(lower.quaternion.angleTo(expected)).toBeLessThan(1e-6)
      expect(node(`${side}Hand`).quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-6)
    }
    expectRolled()
    sample(200)
    expectRolled()
    sample(701, undefined, false)
    expect(lower.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-6)
  })

  it('holds a missed wrist and fingers until the tracked arm releases', () => {
    const { vrm, node } = buildProceduralVRM(version)
    const buffer = new TrackingFrameBuffer(), driver = new AvatarDriver(vrm, buffer, 0)
    const e = envelope({ ...neutralLandmarks(), pose: ELBOWS_BENT.landmarks })
    const finger = { curl: 1, spread: 0 }
    e.frame.leftHand = { wrist: [0, 0, 0, 1], fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger } }
    buffer.publish(e)
    const draw = (time: number) => {
      driver.update(time, 1 / 30, new THREE.Quaternion())
      vrm.update(1 / 30)
      return node('leftHand').quaternion.clone()
    }
    const wrist = draw(0)
    const pinky = node('leftLittleProximal').quaternion.clone()
    expect(wrist.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.3)
    expect(pinky.angleTo(new THREE.Quaternion())).toBeGreaterThan(1)
    buffer.publish(envelope({ ...neutralLandmarks(), pose: ARMS_DOWN.landmarks }, 1000))
    expect(draw(1000).angleTo(wrist)).toBeLessThan(1e-6)
    const lost = structuredClone(ARMS_DOWN.landmarks)
    lost[15].y = 1.2
    buffer.publish(envelope({ ...neutralLandmarks(), pose: lost }, 1500))
    expect(draw(1500).angleTo(wrist)).toBeLessThan(1e-6)
    expect(node('leftLittleProximal').quaternion.angleTo(pinky)).toBeLessThan(1e-6)
    buffer.publish(envelope({ ...neutralLandmarks(), pose: lost }, 1501))
    expect(draw(1501).angleTo(new THREE.Quaternion())).toBeLessThan(1e-6)
    expect(node('leftLittleProximal').quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-6)
  })

  it('reconstructs head and wrist through a moving orbit and a bent arm without another sample', () => {
    const { vrm, node } = buildProceduralVRM(version)
    const buffer = new TrackingFrameBuffer()
    const driver = new AvatarDriver(vrm, buffer, 0)
    const d = neutralLandmarks()
    d.pose = structuredClone(ELBOWS_BENT.landmarks)
    d.pose[11].y -= 0.12
    d.poseWorld = structuredClone(d.pose)
    d.poseWorld[11].z = -0.2
    const e = envelope(d)
    const wrist = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, -Math.PI / 2, -0.3))
    const finger = { curl: 0.6, spread: -0.4 }
    e.frame.leftHand = {
      wrist: wrist.toArray(),
      fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger },
    }
    buffer.publish(e)
    const solverToWorld = new THREE.Quaternion(0, 1, 0, 0)
    const targets = [
      [node('head'), new THREE.Quaternion(...e.frame.face!.rotation)],
      [node('leftHand'), wrist],
    ] as const
    const rest = targets.map(([b]) => b.getWorldQuaternion(new THREE.Quaternion()))
    for (const [i, c] of [
      new THREE.Quaternion(),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.5, 0, 'YXZ')),
    ].entries()) {
      driver.smoothing = i ? 0.95 : 0
      driver.update(i * 20, 0.02, c)
      vrm.update(0.02)
      targets.forEach(([b, obs], j) => {
        const actual = b.getWorldQuaternion(new THREE.Quaternion()).multiply(rest[j].clone().invert())
        const expected = solverToWorld
          .clone()
          .multiply(c)
          .multiply(obs)
          .multiply(solverToWorld.clone().invert())
        expect(actual.angleTo(expected)).toBeLessThan(1e-6)
      })
    }
  })
})

it.each([30, 60, 120])(
  'filters blink and gaze at the fast response, independent of bone smoothing, and holds them without results (%s Hz)',
  (fps) => {
    const { vrm } = buildProceduralVRM('1')
    const buffer = new TrackingFrameBuffer(),
      driver = new AvatarDriver(vrm, buffer, 1)
    const d = neutralLandmarks()
    d.blendshapes = [{ categoryName: 'eyeBlinkLeft', displayName: '', index: 0, score: 0 }]
    const tick = (now: number) => {
      driver.update(now, 1 / fps, new THREE.Quaternion())
      vrm.update(1 / fps)
    }
    buffer.publish(envelope(d))
    tick(0)
    d.blendshapes[0].score = 0.5
    d.face[468].x += 0.05
    d.face[473].x += 0.05
    buffer.publish(envelope(d, 1))
    for (let i = 1; i <= fps / 30; i++) tick((i * 1000) / fps)
    expect(vrm.expressionManager!.getValue('blinkLeft')).toBeCloseTo((0.45 - 0.3) / 0.2)
    expect(vrm.humanoid.getRawBoneNode('leftEye')!.rotation.y).toBeCloseTo((0.9 * Math.PI) / 6)
    for (let i = 1; i <= fps; i++) tick(1000 + (i * 1000) / fps)
    expect(vrm.expressionManager!.getValue('blinkLeft')).toBeCloseTo(1)
    expect(vrm.humanoid.getRawBoneNode('leftEye')!.rotation.y).toBeCloseTo(Math.PI / 6)
  },
)

it('eases the applied spine to rest, not the unclamped shoulder angle', () => {
  const { vrm, node } = buildProceduralVRM('1')
  const d = neutralLandmarks()
  d.pose = structuredClone(T_POSE.landmarks)
  d.poseWorld[11] = { x: 0.1, y: 0, z: Math.sqrt(3) * 0.1 }
  d.poseWorld[12] = { x: -0.1, y: 0, z: -Math.sqrt(3) * 0.1 }
  const buffer = new TrackingFrameBuffer(),
    driver = new AvatarDriver(vrm, buffer, 0)
  const orbit = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 3)
  buffer.publish(envelope(d))
  // At smoothing 0.5, one 1/30 s draw covers half the remaining way.
  for (const [now, expected, poseTracking] of [[0, Math.PI / 4, true], [33, Math.PI / 8, false]] as const) {
    driver.update(now, 1 / 30, orbit, { poseTracking })
    vrm.update(1 / 30)
    driver.smoothing = 0.5
    expect(
      node('spine').getWorldQuaternion(new THREE.Quaternion()).angleTo(new THREE.Quaternion()),
    ).toBeCloseTo(expected)
  }
})

it.each(['0', '1'] as const)(
  'keeps raw debug targets distinct from filtered elbow and finger writes on VRM %s',
  (version) => {
    const { vrm, node } = buildProceduralVRM(version)
    const buffer = new TrackingFrameBuffer(),
      driver = new AvatarDriver(vrm, buffer, 0.5)
    const d = { ...neutralLandmarks(), pose: structuredClone(T_POSE.landmarks) }
    for (const [i, v] of [0, 1].entries()) {
      const e = envelope(d, i * 30)
      const finger = { curl: v, spread: v / 2 }
      for (const side of ['left', 'right'] as const) {
        const arm = e.frame.body![`${side}Arm`]!
        arm.hand.x *= v ? 1 : 2
        e.frame[`${side}Hand`] = {
          fingers: { index: finger, thumb: finger, middle: finger, ring: finger, pinky: finger },
          wrist: null,
        }
      }
      buffer.publish(e)
      driver.update(i * 30, 1 / 30, new THREE.Quaternion())
      vrm.update(1 / 30)
    }
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1
      const elbow = driver.snapshot[`${side}LowerArm`]
      expect(-sign * elbow.raw.y).toBeGreaterThan(0.1)
      expect(elbow.applied.y).toBeCloseTo(elbow.raw.y * 0.5)
      for (const finger of ['LittleProximal', 'ThumbMetacarpal'] as const) {
        const joint = `${side}${finger}` as const
        const raw = driver.snapshot[joint].raw
        expect(raw.z).toBeCloseTo((version === '1' ? -1 : 1) * sign * Math.PI / 2)
        expect(raw.y).toBeCloseTo(sign * Math.PI / 12)
        const applied = node(joint).rotation.clone().reorder('ZYX')
        expect(applied.z).toBeCloseTo((version === '1' ? -1 : 1) * sign * 0.25 * Math.PI)
        expect(applied.y).toBeCloseTo((sign * 0.25 * Math.PI) / 6)
      }
    }
  },
)

it('acquires a new bone from body rest with the configured response', () => {
  const { vrm, node } = buildProceduralVRM('1')
  const buffer = new TrackingFrameBuffer(),
    driver = new AvatarDriver(vrm, buffer, 0.5)
  const d = neutralLandmarks()
  rotateFace(d, 0, 0.6, 0)
  buffer.publish(envelope(d))
  driver.update(0, 1 / 30, new THREE.Quaternion())
  vrm.update(1 / 30)
  expect(node('head').rotation.y).toBeCloseTo(0.3)
})

it.each(['faceTracking', 'poseTracking', 'handTracking'] as const)(
  'rests %s when turned off while other channels keep tracking', (channel) => {
    const { vrm } = buildProceduralVRM('1')
    const buffer = new TrackingFrameBuffer()
    const driver = new AvatarDriver(vrm, buffer, 0)
    const d = { ...neutralLandmarks(), pose: T_POSE.landmarks }
    d.blendshapes.push({ categoryName: 'eyeBlinkLeft', score: 0.5, displayName: '', index: 0 })
    const finger = { curl: 1, spread: 0 }
    for (const [now, remaining] of [[0, 1], [500, 0]]) {
      const e = envelope(d, now)
      e.frame.leftHand = { wrist: null, fingers: { thumb: finger, index: finger, middle: finger, ring: finger, pinky: finger } }
      buffer.publish(e)
      driver.update(now, 1, new THREE.Quaternion(), { [channel]: now === 0 })
      expect(driver.blendshapes.eyeBlinkLeft ?? 0).toBeCloseTo(0.5 * (channel === 'faceTracking' ? remaining : 1))
      expect(Math.abs(driver.snapshot.leftLowerArm.applied.y) > 0.1).toBe(channel !== 'poseTracking' || !!remaining)
      expect(driver.snapshot.leftLittleProximal.applied.z).toBeCloseTo(-Math.PI / 2 * (channel === 'handTracking' ? remaining : 1))
    }
    expect(vrm.expressionManager!.getValue('blinkLeft')).toBe(channel === 'faceTracking' ? 0 : 1)
  },
)

describe.each(['0', '1'] as const)('expression replay on VRM %s', (version) => {
  it.each(['test', 'test2'] as const)('matches every draw of %s', async (clip) => {
    using init = vi.spyOn(LandmarkerSession.prototype, 'initialize').mockResolvedValue(undefined)
    using detect = vi.spyOn(LandmarkerSession.prototype, 'detect')
    const pipeline = await TrackingPipeline.open('holistic', 'CPU')
    const fixture = loadFixture(clip)
    const fallbacks = ['eyeBlinkRight', 'mouthFunnel', 'jawOpen', 'mouthPucker']
    const names = [
      ...fixture.channels.filter((n) => !fallbacks.includes(n)),
      'blinkRight',
      'oh',
      'aa',
      'ou',
      'EyeBlinkSmileLeft',
      'happy',
    ]
    const rigs = (['all', 'noEyes', 'faceTracking', 'poseTracking', 'handTracking'] as const).map((mode) => {
      const { vrm } = buildProceduralVRM(version, names, mode !== 'noEyes')
      const buffer = new TrackingFrameBuffer()
      const bones = Object.values(vrm.humanoid.normalizedHumanBones).map(({ node }) => node)
      return { mode, vrm, bones, buffer, driver: new AvatarDriver(vrm, buffer), fingerprint: replayFingerprint() }
    })
    const image = document.createElement('video'),
      orbit = new THREE.Quaternion()
    let seq = 0
    for (const f of replay(fixture)) {
      detect.mockReturnValue({
        source: f.source,
        face: f.face ?? [],
        pose: f.pose ?? [],
        poseWorld: f.poseWorld ?? [],
        leftHand: [],
        rightHand: [],
        blendshapes: Object.entries(f.blendshapes ?? {}).map(([categoryName, score], index) => ({
          categoryName,
          score,
          index,
          displayName: '',
        })),
      })
      const timestamp = f.time * 1000
      const envelope = pipeline.process(image, { timestamp, seq: seq++, sessionId: 1, streamEpoch: 1, includeRaw: false })
      for (const { mode, vrm, bones, buffer, driver, fingerprint } of rigs) {
        buffer.publish(envelope)
        driver.update(timestamp, 1 / 15, orbit, { [mode]: false })
        vrm.update(1 / 15)
        const values = bones.flatMap((bone) => bone.quaternion.toArray())
        values.push(...vrm.expressionManager!.expressions.map((e) => e.weight))
        values.forEach(fingerprint.add)
      }
    }
    expect(Object.fromEntries(rigs.map(({ mode, fingerprint }) => [mode, fingerprint.result()]))).toMatchSnapshot()
  })
})

it.each([true, false])('keeps a recorded raised hand above the shoulder near the image plane (hand detected: %s)', detected => {
  const { vrm, node } = buildProceduralVRM('1')
  const d = neutralLandmarks()
  d.source = raised.source
  d.pose.length = 11
  d.pose.push(...raised.pose)
  d.poseWorld.length = 11
  d.poseWorld.push(...raised.poseWorld)
  if (detected) d.rightHand = raised.rightHand
  drive(vrm, d)
  const wrist = node('rightHand').getWorldPosition(new THREE.Vector3())
  const forearm = wrist.clone().sub(node('rightLowerArm').getWorldPosition(new THREE.Vector3()))
  expect(THREE.MathUtils.radToDeg(Math.asin(Math.abs(forearm.normalize().z)))).toBeLessThan(25)
  expect(wrist.y).toBeGreaterThan(node('rightUpperArm').getWorldPosition(new THREE.Vector3()).y)
})
