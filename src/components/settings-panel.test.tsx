import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SettingsPanel, type SettingsPanelProps } from './settings-panel'
import type { VRMMeta } from '../lib/vrm/vrm-storage'

describe('SettingsPanel', () => {
  const defaultProps: SettingsPanelProps = {
    smoothing: 0.7,
    onSmoothingChange: vi.fn(),
    faceTrackingEnabled: true,
    onFaceTrackingChange: vi.fn(),
    poseTrackingEnabled: true,
    onPoseTrackingChange: vi.fn(),
    handTrackingEnabled: false,
    onHandTrackingChange: vi.fn(),
    trackingFps: 10,
    onTrackingFpsChange: vi.fn(),
    drawingFps: null,
    onDrawingFpsChange: vi.fn(),
  }

  it('should render smoothing slider', () => {
    render(<SettingsPanel {...defaultProps} />)

    expect(screen.getByLabelText(/smoothing/i)).toBeDefined()
  })

  it('should render tracking toggles', () => {
    render(<SettingsPanel {...defaultProps} />)

    expect(screen.getByLabelText(/face tracking/i)).toBeDefined()
    expect(screen.getByLabelText(/pose tracking/i)).toBeDefined()
    expect(screen.getByLabelText(/hand tracking/i)).toBeDefined()
  })

  it('should call onSmoothingChange when slider changes', () => {
    const onSmoothingChange = vi.fn()
    render(<SettingsPanel {...defaultProps} onSmoothingChange={onSmoothingChange} />)

    const slider = screen.getByLabelText(/smoothing/i)
    fireEvent.change(slider, { target: { value: '0.8' } })

    expect(onSmoothingChange).toHaveBeenCalledWith(0.8)
  })

  it('caps the smoothing slider at 0.9', () => {
    render(<SettingsPanel {...defaultProps} />)

    expect(screen.getByLabelText(/smoothing/i)).toHaveAttribute('max', '0.9')
  })

  it('should show import VRM button when onVRMImport provided', () => {
    const onVRMImport = vi.fn()
    render(<SettingsPanel {...defaultProps} onVRMImport={onVRMImport} />)

    expect(screen.getByTestId('import-vrm-button')).toBeDefined()
  })

  it.each([true, false])('shows smiling blink in the Avatar section only when bound (%s)', (smilingBlink) => {
    render(<SettingsPanel {...defaultProps} onVRMImport={vi.fn()}
      capabilities={{ perfectSync: 14, presetBlink: true, presetMouth: true, smilingBlink, gaze: 'bone' }} />)
    const expected = smilingBlink
      ? 'Perfect Sync 14 · preset blink · preset mouth · smiling blink · bone gaze'
      : 'Perfect Sync 14 · preset blink · preset mouth · bone gaze'
    expect(screen.getByText(expected)).toBeVisible()
  })

  it('should not show import VRM button when onVRMImport not provided', () => {
    render(<SettingsPanel {...defaultProps} />)

    expect(screen.queryByTestId('import-vrm-button')).toBeNull()
  })

  it('should call onVRMImport when file selected', () => {
    const onVRMImport = vi.fn()
    render(<SettingsPanel {...defaultProps} onVRMImport={onVRMImport} />)

    const fileInput = screen.getByTestId('vrm-file-input')
    const file = new File(['vrm content'], 'avatar.vrm', { type: 'model/gltf-binary' })

    Object.defineProperty(fileInput, 'files', { value: [file] })
    fireEvent.change(fileInput)

    expect(onVRMImport).toHaveBeenCalledWith(file)
  })

  it('should disable import button when vrmLoading is true', () => {
    const onVRMImport = vi.fn()
    render(<SettingsPanel {...defaultProps} onVRMImport={onVRMImport} vrmLoading={true} />)

    const button = screen.getByTestId('import-vrm-button')
    expect(button).toBeDisabled()
    expect(button).toHaveTextContent('Loading...')
  })

  it('should render tracking FPS slider', () => {
    render(<SettingsPanel {...defaultProps} />)

    expect(screen.getByLabelText(/tracking fps/i)).toMatchObject({ min: '5', max: '20', step: '1' })
  })

  it('should call onTrackingFpsChange when tracking FPS slider changes', () => {
    const onTrackingFpsChange = vi.fn()
    render(<SettingsPanel {...defaultProps} onTrackingFpsChange={onTrackingFpsChange} />)

    const slider = screen.getByLabelText(/tracking fps/i)
    fireEvent.change(slider, { target: { value: '15' } })

    expect(onTrackingFpsChange).toHaveBeenCalledWith(15)
  })

  it('enables a 60 FPS cap when display matching is unchecked', () => {
    const onDrawingFpsChange = vi.fn()
    const { rerender } = render(<SettingsPanel {...defaultProps} onDrawingFpsChange={onDrawingFpsChange} />)
    const checkbox = screen.getByLabelText('Match display refresh rate')
    const slider = screen.getByLabelText(/drawing fps/i)
    expect(checkbox).toBeChecked()
    expect(slider).toBeDisabled()
    fireEvent.click(checkbox)
    expect(onDrawingFpsChange).toHaveBeenCalledWith(60)
    rerender(<SettingsPanel {...defaultProps} drawingFps={60} onDrawingFpsChange={onDrawingFpsChange} />)
    expect(checkbox).not.toBeChecked()
    expect(slider).toBeEnabled()
    expect(slider).toMatchObject({ min: '15', max: '120', step: '5', value: '60' })
    fireEvent.change(slider, { target: { value: '30' } })
    expect(onDrawingFpsChange).toHaveBeenLastCalledWith(30)
    fireEvent.click(checkbox)
    expect(onDrawingFpsChange).toHaveBeenLastCalledWith(null)
  })

  describe('VRM Gallery', () => {
    const mockVRMs: VRMMeta[] = [
      { id: 1, name: 'avatar-a.vrm', size: 1000, createdAt: 1000, lastUsedAt: 2000, thumbnail: new Blob([], { type: 'image/jpeg' }) },
      { id: 2, name: 'avatar-b.vrm', size: 2000, createdAt: 1100, lastUsedAt: 2100, thumbnail: new Blob([], { type: 'image/jpeg' }) },
    ]

    it('should render gallery when storedVRMs provided', () => {
      const onVRMImport = vi.fn()
      render(
        <SettingsPanel
          {...defaultProps}
          onVRMImport={onVRMImport}
          storedVRMs={mockVRMs}
          activeVrmId={1}
        />
      )

      expect(screen.getByTestId('vrm-gallery')).toBeDefined()
      expect(screen.getByTestId('vrm-gallery-item-1')).toBeDefined()
      expect(screen.getByTestId('vrm-gallery-item-2')).toBeDefined()
    })

    it('should not render gallery when storedVRMs is empty', () => {
      const onVRMImport = vi.fn()
      render(
        <SettingsPanel
          {...defaultProps}
          onVRMImport={onVRMImport}
          storedVRMs={[]}
        />
      )

      expect(screen.queryByTestId('vrm-gallery')).toBeNull()
    })

    it('should call onVRMSelect when thumbnail clicked', () => {
      const onVRMImport = vi.fn()
      const onVRMSelect = vi.fn()
      render(
        <SettingsPanel
          {...defaultProps}
          onVRMImport={onVRMImport}
          storedVRMs={mockVRMs}
          onVRMSelect={onVRMSelect}
        />
      )

      fireEvent.click(screen.getByTestId('vrm-gallery-item-2'))
      expect(onVRMSelect).toHaveBeenCalledWith(2)
    })

    it('should call onVRMDelete when delete button clicked', () => {
      const onVRMImport = vi.fn()
      const onVRMDelete = vi.fn()
      render(
        <SettingsPanel
          {...defaultProps}
          onVRMImport={onVRMImport}
          storedVRMs={mockVRMs}
          onVRMDelete={onVRMDelete}
        />
      )

      fireEvent.click(screen.getByTestId('vrm-delete-1'))
      expect(onVRMDelete).toHaveBeenCalledWith(1)
    })

    it('should highlight active VRM', () => {
      const onVRMImport = vi.fn()
      render(
        <SettingsPanel
          {...defaultProps}
          onVRMImport={onVRMImport}
          storedVRMs={mockVRMs}
          activeVrmId={2}
        />
      )

      const item2 = screen.getByTestId('vrm-gallery-item-2')
      // jsdom normalizes hex to rgb
      expect(item2.style.borderColor).toBe('rgb(79, 195, 247)')
    })

    describe('thumbnails', () => {
      afterEach(() => {
        vi.unstubAllGlobals()
      })

      it('creates one object URL per thumbnail and revokes it on unmount', () => {
        const createObjectURL = vi.fn((blob: Blob) => `blob:${blob.size}`)
        const revokeObjectURL = vi.fn()
        vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }))
        const vrms: VRMMeta[] = [
          { ...mockVRMs[0], thumbnail: new Blob(['a'], { type: 'image/jpeg' }) },
          { ...mockVRMs[1], thumbnail: new Blob(['bb'], { type: 'image/jpeg' }) },
        ]
        const props = { ...defaultProps, onVRMImport: vi.fn(), storedVRMs: vrms }

        const { rerender, unmount } = render(<SettingsPanel {...props} />)
        rerender(<SettingsPanel {...props} smoothing={0.6} />)
        expect(createObjectURL).toHaveBeenCalledTimes(2)

        unmount()
        expect(revokeObjectURL.mock.calls.map(([url]) => url).sort()).toEqual(['blob:1', 'blob:2'])
      })
    })

    it('should keep import button alongside gallery', () => {
      const onVRMImport = vi.fn()
      render(
        <SettingsPanel
          {...defaultProps}
          onVRMImport={onVRMImport}
          storedVRMs={mockVRMs}
        />
      )

      expect(screen.getByTestId('import-vrm-button')).toBeDefined()
      expect(screen.getByTestId('vrm-gallery')).toBeDefined()
    })
  })
})
