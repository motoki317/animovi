import { expect, it } from 'vitest'
import { lightIntensity } from './lighting'

it.each([[0, 0], [0.2, Math.PI / 5], [1, Math.PI], [2, 2 * Math.PI]])(
  'maps slider value %s to three.js intensity %s', (value, expected) => {
    expect(lightIntensity(value)).toBeCloseTo(expected)
  },
)
