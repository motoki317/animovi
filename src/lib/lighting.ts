export const lightingControls = [
  { key: 'light', label: 'Light', min: 0, max: 2, step: 0.05, initial: 1, unit: '' },
  { key: 'ambient', label: 'Ambient', min: 0, max: 1, step: 0.05, initial: 0, unit: '' },
  // −55°/40° matches the lit side of a test avatar in VRChat and separates hair strands better than −30°/45°.
  { key: 'sunYaw', label: 'Sun yaw', min: -180, max: 180, step: 5, initial: -55, unit: '°' },
  { key: 'sunPitch', label: 'Sun pitch', min: -30, max: 90, step: 5, initial: 40, unit: '°' },
  // At 1 the shadow across the bangs turns much darker; 0.5 still separates strands without dark patches on the cheeks.
  { key: 'shadows', label: 'Shadows', min: 0, max: 1, step: 0.05, initial: 0.5, unit: '' },
  { key: 'ao', label: 'Ambient occlusion', min: 0, max: 1, step: 0.05, initial: 0, unit: '' },
] as const

// MToon's Lambert term divides diffuse light by π, so a slider value of 1 needs intensity π for full diffuse color.
export function lightIntensity(value: number) {
  return value * Math.PI
}
