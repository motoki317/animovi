import { useSettingsStore, type SettingsControl } from '../stores/settings-store'
import type { drawingCap } from '../lib/tracking-controls'

interface SettingsSliderProps {
  control: SettingsControl | typeof drawingCap
  disabled?: boolean
}

export function SettingsSlider({ control, disabled }: SettingsSliderProps) {
  const { key, label, min, max, step, unit, initial } = control
  const value = useSettingsStore((s) => s[key])
  return (
    <label htmlFor={key} style={{ display: 'block', marginBottom: '0.5rem' }}>
      {label}: {value === null ? 'Display' : value.toFixed(step < 1 ? 2 : 0) + unit}
      <input
        id={key} disabled={disabled || value === null} type="range" min={min} max={max} step={step} value={value ?? initial}
        onChange={e => useSettingsStore.setState({ [key]: e.target.valueAsNumber })}
        style={{ display: 'block', width: '100%' }}
      />
    </label>
  )
}
