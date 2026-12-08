export const lightingControls = [
  { key: 'light', label: 'Light', min: 0, max: 2, step: 0.05, initial: 1, unit: '' },
  { key: 'ambient', label: 'Ambient', min: 0, max: 1, step: 0.05, initial: 0, unit: '' },
  { key: 'sunYaw', label: 'Sun yaw', min: -180, max: 180, step: 5, initial: -55, unit: '°' },
  { key: 'sunPitch', label: 'Sun pitch', min: -30, max: 90, step: 5, initial: 40, unit: '°' },
  { key: 'shadows', label: 'Shadows', min: 0, max: 1, step: 0.05, initial: 0.5, unit: '' },
  { key: 'ao', label: 'Ambient occlusion', min: 0, max: 1, step: 0.05, initial: 0, unit: '' },
] as const
export type LightingKey = typeof lightingControls[number]['key']
type LightingSettings = Record<LightingKey, number>

export function restoreLighting(saved?: Partial<LightingSettings>): LightingSettings {
  return Object.fromEntries(lightingControls.map(({ key, min, max, step, initial }) => {
    const value = saved?.[key]
    const valid = typeof value === 'number' && value >= min && value <= max
      && value === Math.round(value / step) / (1 / step)
    return [key, valid ? value : initial]
  })) as LightingSettings
}

// MToon's Lambert term divides diffuse light by π, so a slider value of 1 needs intensity π for full diffuse color.
export function lightIntensity(value: number) {
  return value * Math.PI
}
