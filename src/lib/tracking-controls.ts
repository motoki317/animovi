// Detection dominates tracking cost, so 10/s keeps the worker about a quarter busy (estimated from per-call cost).
// Easing toward each result keeps motion smooth between results, as VRChat's 10/s IK sync does with interpolation.
export const trackingRate = { key: 'trackingFps', label: 'Tracking FPS', min: 5, max: 20, step: 1, initial: 10, unit: '' } as const
// 0.7 gives a 93 ms time constant: it damps detection noise yet covers about two thirds of each step before the next 10/s result.
export const smoothingControl = { key: 'smoothing', label: 'Smoothing', min: 0, max: 0.9, step: 0.1, initial: 0.7, unit: '' } as const
export const drawingCap = { key: 'drawingFps', label: 'Drawing FPS', min: 15, max: 120, step: 5, initial: 60, unit: '' } as const
