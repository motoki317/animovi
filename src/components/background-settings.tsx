'use client'

import type { ChangeEvent } from 'react'
import { useSettingsStore, type BackgroundType } from '../stores/settings-store'
import './background-settings.css'

interface BackgroundSettingsProps {
  imageUrl?: string
  onImageUpload: (file: File) => void
}

const TYPES: { value: BackgroundType; label: string }[] = [
  { value: 'solid', label: 'Solid Color' },
  { value: 'transparent', label: 'Transparent (OBS)' },
  { value: 'image', label: 'Image' },
]

const PRESET_COLORS = [
  { name: 'White', color: '#ffffff' },
  { name: 'Black', color: '#000000' },
  { name: 'Green', color: '#00ff00' },
  { name: 'Blue', color: '#0000ff' },
  { name: 'Red', color: '#ff0000' },
  { name: 'Gray', color: '#808080' },
]

export function BackgroundSettings({ imageUrl, onImageUpload }: BackgroundSettingsProps) {
  const type = useSettingsStore((s) => s.backgroundType)
  const color = useSettingsStore((s) => s.backgroundColor)
  const setColor = (backgroundColor: string) => useSettingsStore.setState({ backgroundColor })

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      e.target.value = ''
      onImageUpload(file)
    }
  }

  return (
    <div className="background-settings">
      <fieldset className="background-settings__types">
        <legend className="background-settings__legend">Background Type</legend>

        {TYPES.map(({ value, label }) => (
          <label key={value} className="background-settings__option">
            <input
              type="radio"
              name="bg-type"
              value={value}
              checked={type === value}
              onChange={() => useSettingsStore.setState({ backgroundType: value })}
            />
            {label}
          </label>
        ))}
      </fieldset>

      {type === 'solid' && (
        <div className="background-settings__color-section">
          <label className="background-settings__color-label">
            Color
            <input
              type="color"
              data-testid="color-input"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="background-settings__color-input"
            />
          </label>

          <div
            data-testid="color-presets"
            className="background-settings__presets"
          >
            {PRESET_COLORS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                aria-label={preset.name}
                className="background-settings__preset"
                style={{ backgroundColor: preset.color }}
                onClick={() => setColor(preset.color)}
              />
            ))}
          </div>
        </div>
      )}

      {type === 'image' && (
        <div className="background-settings__image-section">
          <label className="background-settings__image-label">
            Upload Background Image
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="background-settings__image-input"
            />
          </label>
          {imageUrl && (
            <div
              className="background-settings__preview"
              style={{ backgroundImage: `url(${imageUrl})` }}
            />
          )}
        </div>
      )}
    </div>
  )
}
