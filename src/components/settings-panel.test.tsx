import { describe, it, expect, vi, beforeEach, onTestFinished } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SettingsPanel, type SettingsPanelProps } from './settings-panel'
import { useSettingsStore } from '../stores/settings-store'
import type { VRMMeta } from '../lib/vrm/vrm-storage'

describe('SettingsPanel', () => {
  const defaultProps: SettingsPanelProps = {
    vrmLoading: false,
    storedVRMs: [],
    onVRMImport: vi.fn(),
    onVRMSelect: vi.fn(),
    onVRMDelete: vi.fn(),
    cameraReady: true,
    onCameraEdit: vi.fn(),
    onCameraReset: vi.fn(),
    onRecenter: vi.fn(),
    background: { url: undefined, error: undefined, upload: vi.fn() },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    useSettingsStore.setState(useSettingsStore.getInitialState())
  })

  it.each([
    ['Face Tracking', 'faceTrackingEnabled'],
    ['Pose Tracking', 'poseTrackingEnabled'],
    ['Hand Tracking', 'handTrackingEnabled'],
  ] as const)('toggles %s', (label, key) => {
    render(<SettingsPanel {...defaultProps} />)
    const checkbox = screen.getByLabelText(label)
    expect(checkbox).toBeChecked()

    fireEvent.click(checkbox)

    expect(checkbox).not.toBeChecked()
    expect(useSettingsStore.getState()[key]).toBe(false)
  })

  it.each([
    [/^Smoothing/, 'smoothing', 0.8],
    [/^Tracking FPS/, 'trackingFps', 15],
  ] as const)('sets %s from its slider', (label, key, value) => {
    render(<SettingsPanel {...defaultProps} />)

    fireEvent.change(screen.getByLabelText(label), { target: { value: String(value) } })

    expect(useSettingsStore.getState()[key]).toBe(value)
  })

  it.each([true, false])('shows smiling blink in the Avatar section only when bound (%s)', (smilingBlink) => {
    render(<SettingsPanel {...defaultProps}
      capabilities={{ perfectSync: 14, presetBlink: true, presetMouth: true, smilingBlink, gaze: 'bone' }} />)
    const expected = smilingBlink
      ? 'Perfect Sync 14 · preset blink · preset mouth · smiling blink · bone gaze'
      : 'Perfect Sync 14 · preset blink · preset mouth · bone gaze'
    expect(screen.getByText(expected)).toBeVisible()
  })

  it('says in the Avatar section why an avatar was not saved', () => {
    render(<SettingsPanel {...defaultProps} saveError="Could not save this avatar." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save this avatar.')
  })

  it('should call onVRMImport when file selected', () => {
    render(<SettingsPanel {...defaultProps} />)

    const file = new File(['vrm content'], 'avatar.vrm', { type: 'model/gltf-binary' })
    fireEvent.change(screen.getByTestId('vrm-file-input'), { target: { files: [file] } })

    expect(defaultProps.onVRMImport).toHaveBeenCalledWith(file)
  })

  it('should disable import button when vrmLoading is true', () => {
    render(<SettingsPanel {...defaultProps} vrmLoading />)

    const button = screen.getByTestId('import-vrm-button')
    expect(button).toBeDisabled()
    expect(button).toHaveTextContent('Loading...')
  })

  it('enables a 60 FPS cap when display matching is unchecked', () => {
    render(<SettingsPanel {...defaultProps} />)
    const drawingFps = () => useSettingsStore.getState().drawingFps
    const checkbox = screen.getByLabelText('Match display refresh rate')
    const slider = screen.getByLabelText(/drawing fps/i)
    expect(checkbox).toBeChecked()
    expect(slider).toBeDisabled()
    fireEvent.click(checkbox)
    expect(drawingFps()).toBe(60)
    expect(checkbox).not.toBeChecked()
    expect(slider).toBeEnabled()
    expect(slider).toMatchObject({ min: '15', max: '120', step: '5', value: '60' })
    fireEvent.change(slider, { target: { value: '30' } })
    expect(drawingFps()).toBe(30)
    fireEvent.click(checkbox)
    expect(drawingFps()).toBeNull()
  })

  describe('VRM Gallery', () => {
    const mockVRMs: VRMMeta[] = [
      { id: 1, name: 'avatar-a.vrm', thumbnail: new Blob([], { type: 'image/jpeg' }) },
      { id: 2, name: 'avatar-b.vrm', thumbnail: new Blob([], { type: 'image/jpeg' }) },
    ]

    it('should not render gallery when storedVRMs is empty', () => {
      render(<SettingsPanel {...defaultProps} />)

      expect(screen.queryByTestId('vrm-gallery')).toBeNull()
    })

    it('offers a button that the keyboard can reach for each avatar', () => {
      render(<SettingsPanel {...defaultProps} storedVRMs={mockVRMs} />)

      fireEvent.click(screen.getByRole('button', { name: mockVRMs[1].name }))
      expect(defaultProps.onVRMSelect).toHaveBeenCalledWith(2)
    })

    it('should call only onVRMDelete when delete button clicked', () => {
      render(<SettingsPanel {...defaultProps} storedVRMs={mockVRMs} />)

      fireEvent.click(screen.getByTestId('vrm-delete-1'))
      expect(defaultProps.onVRMDelete).toHaveBeenCalledWith(1)
      expect(defaultProps.onVRMSelect).not.toHaveBeenCalled()
    })

    // The load would store the deleted ID as the last avatar, and the next start would fail.
    it('keeps every avatar while one loads', () => {
      render(<SettingsPanel {...defaultProps} storedVRMs={mockVRMs} vrmLoading />)
      fireEvent.click(screen.getByTestId('vrm-delete-1'))
      expect(defaultProps.onVRMDelete).not.toHaveBeenCalled()
    })

    it('should highlight active VRM', () => {
      useSettingsStore.setState({ lastVrmId: 2 })
      render(<SettingsPanel {...defaultProps} storedVRMs={mockVRMs} />)

      const item2 = screen.getByTestId('vrm-gallery-item-2')
      // jsdom normalizes hex to rgb
      expect(item2.style.borderColor).toBe('rgb(79, 195, 247)')
    })

    it('creates one object URL per thumbnail and revokes it on unmount', () => {
      const createObjectURL = vi.fn((blob: Blob) => `blob:${blob.size}`)
      const revokeObjectURL = vi.fn()
      vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }))
      onTestFinished(() => { vi.unstubAllGlobals() })
      const storedVRMs: VRMMeta[] = [
        { ...mockVRMs[0], thumbnail: new Blob(['a'], { type: 'image/jpeg' }) },
        { ...mockVRMs[1], thumbnail: new Blob(['bb'], { type: 'image/jpeg' }) },
      ]

      const { rerender, unmount } = render(<SettingsPanel {...defaultProps} storedVRMs={storedVRMs} />)
      rerender(<SettingsPanel {...defaultProps} storedVRMs={storedVRMs} vrmLoading />)
      expect(createObjectURL).toHaveBeenCalledTimes(2)

      unmount()
      expect(revokeObjectURL.mock.calls.map(([url]) => url).sort()).toEqual(['blob:1', 'blob:2'])
    })
  })
})
