export interface SliderControl<K extends string> {
  key: K
  label: string
  min: number
  max: number
  step: number
  initial: number
  unit: string
}

export function validSliderValue({ min, max, step }: SliderControl<string>, value: unknown): value is number {
  return typeof value === 'number' && value >= min && value <= max
    && value === Math.round(value / step) / (1 / step)
}

export function restoreControls<K extends string>(controls: readonly SliderControl<K>[], saved?: Partial<Record<K, number>>) {
  return Object.fromEntries(controls.map(control => {
    const value = saved?.[control.key]
    return [control.key, validSliderValue(control, value) ? value : control.initial]
  })) as Record<K, number>
}
