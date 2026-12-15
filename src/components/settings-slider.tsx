import type { SliderControl } from '../lib/slider-control'

interface SettingsSliderProps {
  control: SliderControl<string>
  value: number | null
  onChange: (value: number) => void
  disabled?: boolean
}

export function SettingsSlider({ control, value, onChange, disabled }: SettingsSliderProps) {
  const { key, label, min, max, step, unit, initial } = control
  return (
    <label htmlFor={key} style={{ display: 'block', marginBottom: '0.5rem' }}>
      {label}: {value === null ? 'Display' : value.toFixed(step < 1 ? 2 : 0) + unit}
      <input
        id={key} disabled={disabled || value === null} type="range" min={min} max={max} step={step} value={value ?? initial}
        onChange={e => onChange(e.target.valueAsNumber)}
        style={{ display: 'block', width: '100%' }}
      />
    </label>
  )
}
