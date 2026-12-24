import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { observe } from '../estimation/observation'
import { samplePlacement } from '../estimation/placement'
import { sampleViewpoint } from '../estimation/viewpoint'
import { solveBodyFrame } from '../solver/body-frame'
import { loadFixture, replay } from '../test-utils/tracking-fixture'
import { replayFingerprint } from '../test-utils/replay-fingerprint'
import { Engine } from '../engine/engine'
import type { CameraFraming } from './framing'

it.each(['test', 'test2'] as const)('preserves every camera draw of %s', (clip) => {
  const framing: CameraFraming = { azimuth: -0.8, polar: 1.3, distance: 3.7, offset: [0.1, 0.2, -0.1] }
  const metrics = { anchor: new Vector3(0.3, 1.7, -0.2), unit: 0.5 }
  let seq = 0
  const modes = (['off', 'position', 'position-and-angle'] as const).map((mode) => ({
    mode,
    engine: new Engine([], { presets: [], customs: [], lookAt: 'none' }, metrics),
    fingerprint: replayFingerprint(),
  }))
  for (const f of replay(loadFixture(clip))) {
    const obs = observe({
      source: f.source,
      face: f.face ?? [],
      pose: f.pose ?? [],
      poseWorld: f.poseWorld ?? [],
      leftHand: [],
      rightHand: [],
      blendshapes: [],
    })
    const placement = samplePlacement(obs)
    const now = f.time * 1000
    const frame = {
      ...solveBodyFrame(obs),
      source: f.source,
      face: null,
      placement,
      view: sampleViewpoint(obs),
      timestamp: now,
    }
    seq++
    for (const { mode, engine, fingerprint } of modes) {
      engine.observe(1, seq, frame)
      const { camera, C } = engine.draw(now, 1 / 15, {
        cameraFollow: mode,
        aspect: 16 / 9,
        framing,
        smoothing: 0.5,
        parts: { face: true, torso: true, arms: true, hands: true },
        positionSmoothing: 0.3,
        angleSmoothing: 0.8,
      })
      ;[...camera.position.toArray(), ...camera.quaternion.toArray(), ...C.toArray()].forEach(fingerprint.add)
    }
  }
  expect(Object.fromEntries(modes.map(({ mode, fingerprint }) => [mode, fingerprint.result()]))).toMatchSnapshot()
})
