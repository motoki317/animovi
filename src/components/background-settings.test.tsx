import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { BackgroundSettings } from './background-settings'
import { useSettingsStore } from '../stores/settings-store'

describe('BackgroundSettings', () => {
  beforeEach(() => {
    useSettingsStore.setState(useSettingsStore.getInitialState())
  })

  it('should allow solid color background', () => {
    useSettingsStore.setState({ backgroundColor: '#4a90d9' })
    render(<BackgroundSettings onImageUpload={vi.fn()} />)

    const colorInput = screen.getByTestId('color-input')
    expect(colorInput).toHaveValue('#4a90d9')

    fireEvent.change(colorInput, { target: { value: '#ff0000' } })

    expect(useSettingsStore.getState().backgroundColor).toBe('#ff0000')
  })

  it('should switch between background types and show the color picker only for solid', () => {
    render(<BackgroundSettings onImageUpload={vi.fn()} />)
    expect(screen.getByTestId('color-input')).toBeVisible()

    const transparentOption = screen.getByRole('radio', { name: /transparent/i })
    fireEvent.click(transparentOption)

    expect(transparentOption).toBeChecked()
    expect(useSettingsStore.getState().backgroundType).toBe('transparent')
    expect(screen.queryByTestId('color-input')).not.toBeInTheDocument()
  })

  it('should handle image file selection', () => {
    useSettingsStore.setState({ backgroundType: 'image' })
    const onImageUpload = vi.fn()
    render(<BackgroundSettings onImageUpload={onImageUpload} />)

    const file = new File(['image'], 'bg.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText(/upload/i), { target: { files: [file] } })

    expect(onImageUpload).toHaveBeenCalledWith(file)
  })

  it('should apply preset color when clicked', () => {
    render(<BackgroundSettings onImageUpload={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: /green/i }))

    expect(useSettingsStore.getState().backgroundColor).toBe('#00ff00')
  })
})
