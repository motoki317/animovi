// @vitest-environment node
import { expect, it } from 'vitest'
import { ExpressionRouterCore } from './expression-router-core'

it('keeps original target keys and emits one clear before yielding a slot', () => {
  const core = new ExpressionRouterCore({
    presets: ['aa'],
    customs: ['BlendShape.CHEEKPUFF'],
    lookAt: 'bone',
  })
  expect(core.targets).toEqual([
    { type: 'custom', name: 'BlendShape.CHEEKPUFF' },
    { type: 'preset', name: 'aa' },
  ])
  expect(core.update(null)).toMatchObject({ weights: [undefined, undefined], gaze: undefined })
  expect(core.update({ blendshapes: { cheekPuff: 0.2, jawOpen: 0.3 }, gaze: { x: 1, y: -1 } })).toEqual({
    weights: [0.2, 0.3],
    gaze: { pitch: -Math.PI / 6, yaw: Math.PI / 6 },
  })
  expect(core.update(null)).toEqual({ weights: [0, 0], gaze: { pitch: 0, yaw: 0 } })
  expect(core.update(null)).toEqual({ weights: [undefined, undefined], gaze: undefined })
})
