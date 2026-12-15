// Detection dominates tracking cost, so 10/s keeps the worker about a quarter busy (estimated from per-call cost).
// Prediction between results keeps motion smooth, as VRChat's 10/s IK sync does with interpolation.
export const trackingRate = { key: 'trackingFps', label: 'Tracking FPS', min: 5, max: 20, step: 1, initial: 10, unit: '' } as const
// 0.7 damps the overshoot and detection noise that prediction amplifies at 10 results per second.
export const smoothingControl = { key: 'smoothing', label: 'Smoothing', min: 0, max: 0.9, step: 0.1, initial: 0.7, unit: '' } as const
export const drawingCap = { key: 'drawingFps', label: 'Drawing FPS', min: 15, max: 120, step: 5, initial: 60, unit: '' } as const
