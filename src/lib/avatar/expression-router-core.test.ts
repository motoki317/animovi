// @vitest-environment node
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { rolldown } from 'rolldown'
import { expect, it } from 'vitest'
import { ExpressionRouterCore } from './expression-router-core'

it('bundles for a host without a browser or a renderer', async () => {
  await using bundle = await rolldown({ input: resolve(import.meta.dirname, 'expression-router-core.ts') })
  const {
    output: [chunk],
  } = await bundle.generate({ format: 'iife', name: 'engine' })
  expect(chunk.code).not.toMatch(/\b(window|document)\b/)
  runInNewContext(
    chunk.code + ';new engine.ExpressionRouterCore({presets: [], customs: [], lookAt: "none"}).update(null)',
  )
})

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
