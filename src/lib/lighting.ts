export const lightControl = { key: 'light', label: 'Light', max: 2, initial: 1 } as const
export const ambientControl = { key: 'ambient', label: 'Ambient', max: 1, initial: 0 } as const
export const lightingControls = [lightControl, ambientControl] as const
type LightingControl = typeof lightingControls[number]
export type LightingKey = LightingControl['key']

const stepsPerUnit = 20
export const lightingStep = 1 / stepsPerUnit

export function savedLightLevel(value: unknown, { max, initial }: LightingControl) {
  return typeof value === 'number' && value >= 0 && value <= max && Number.isInteger(value * stepsPerUnit)
    ? value : initial
}

// MToon's Lambert term divides diffuse light by π, so a slider value of 1 needs intensity π for full diffuse color.
export function lightIntensity(value: number) {
  return value * Math.PI
}
