import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { observe } from '../estimation/observation'
import { estimators } from '../estimation'
import { solveBodyFrame } from '../solver/body-frame'
import { loadFixture, replay } from '../test-utils/tracking-fixture'
import { replayFingerprint } from '../test-utils/replay-fingerprint'
import { CameraRig } from './camera-rig'
import { BASE_VIEW, ViewpointFollower } from './viewpoint-follower'

it.each(['test', 'test2'] as const)('preserves every camera draw of %s', clip => {
  const rig = new CameraRig(document.createElement('canvas'),
    () => ({ azimuth: -0.8, polar: 1.3, distance: 3.7, offset: [0.1, 0.2, -0.1] }), () => {}, () => {})
  rig.setMetrics({ anchor: new Vector3(0.3, 1.7, -0.2), unit: 0.5 })
  rig.resize(16 / 9)
  const modes = (['off', 'position', 'position-and-angle'] as const).map(mode => ({
    mode, follower: new ViewpointFollower(), fingerprint: replayFingerprint(),
  }))
  for (const f of replay(loadFixture(clip))) {
    const obs = observe({ source: f.source, face: f.face ?? [], pose: f.pose ?? [], poseWorld: f.poseWorld ?? [],
      leftHand: [], rightHand: [], blendshapes: [] })
    const placement = estimators.placement.sample(obs)
    const view = solveBodyFrame(obs).body ? estimators.viewpoint.sample(obs) : null
    const now = f.time * 1000
    for (const { mode, follower, fingerprint } of modes) {
      follower.observe(1, now, placement, view)
      const state = follower.update(now, 1 / 15, mode === 'position-and-angle', { positionSmoothing: 0.3, angleSmoothing: 0.8 })
      const { camera, C } = rig.compose(mode === 'off' ? BASE_VIEW : state)
      ;[...camera.position.toArray(), ...camera.quaternion.toArray(), ...C.toArray()].forEach(fingerprint.add)
    }
  }
  rig.dispose()
  expect(Object.fromEntries(modes.map(({ mode, fingerprint }) => [mode, fingerprint.result()]))).toMatchSnapshot()
})
