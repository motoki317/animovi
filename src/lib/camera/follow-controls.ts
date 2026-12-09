export const followControls = [
  { key: 'positionSmoothing', label: 'Position smoothing', min: 0, max: 1, step: 0.05, initial: 0.30, unit: ' s' },
  { key: 'angleSmoothing', label: 'Angle smoothing', min: 0, max: 2, step: 0.05, initial: 0.80, unit: ' s' },
] as const

export type FollowSmoothing = Record<typeof followControls[number]['key'], number>
