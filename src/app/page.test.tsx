import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { loadBackground, saveBackground } from '../lib/background-storage'
import HomePage from './page'
import { updateThumbnail } from '../lib/vrm/vrm-storage'
import { useSettingsStore } from '../stores/settings-store'
import { useTrackingStore } from '../stores/tracking-store'
import type { BackgroundConfig } from '../components/background-settings'

vi.mock('../lib/background-storage', () => ({
  loadBackground: vi.fn(async () => undefined),
  saveBackground: vi.fn(async () => undefined),
}))

const mocks = vi.hoisted(() => ({
  loader: {
    vrm: null as object | null,
    lastSavedId: null as number | null,
    error: null as Error | null,
  },
  recenter: vi.fn(),
  importError: null as Error | null,
  cameraError: null as Error | null,
  trackingError: null as Error | null,
  isWaitingForVideo: false,
  loadFromStorage: vi.fn((_id: number) => Promise.resolve()),
  captureThumbnail: vi.fn(() => Promise.resolve(new Blob(['jpeg']))),
  settings: {} as Record<string, unknown>,
  props: {} as {
    settingsPanel?: { onVRMImport?: (file: File) => void }
    background?: { onChange: (config: BackgroundConfig) => void }
  },
  supported: true,
}))

vi.mock('../components/camera-provider', () => ({
  CameraProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="camera-provider">{children}</div>
  ),
  useCamera: () => ({
    stream: null,
    error: mocks.cameraError,
    isLoading: false,
    switchCamera: vi.fn(),
    devices: [],
  }),
}))

vi.mock('../lib/compat/browser-support', () => ({
  checkBrowserSupport: () => ({
    webgl2: mocks.supported,
    mediaDevices: mocks.supported,
    serviceWorker: true,
    supported: mocks.supported,
    missing: mocks.supported ? [] : ['WebGL2', 'Camera API'],
  }),
}))

vi.mock('../components/avatar-scene', async () => {
  const { useImperativeHandle } = await import('react')
  return {
    AvatarScene: ({ vrm, backgroundImageUrl, ref }: {
      vrm: unknown
      backgroundImageUrl?: string
      ref?: React.Ref<unknown>
    }) => {
      useImperativeHandle(ref, () => ({ captureThumbnail: mocks.captureThumbnail }))
      return (
        <div
          data-testid="avatar-scene"
          data-has-vrm={vrm ? 'true' : 'false'}
          data-background-image-url={backgroundImageUrl}
        />
      )
    },
  }
})

vi.mock('../components/settings-panel', () => ({
  SettingsPanel: (props: typeof mocks.props.settingsPanel) => {
    mocks.props.settingsPanel = props
    return <div data-testid="settings-panel" />
  },
}))

vi.mock('../components/background-settings', () => ({
  BackgroundSettings: (props: typeof mocks.props.background) => {
    mocks.props.background = props
    return <div data-testid="background-settings" />
  },
}))

vi.mock('../components/debug-view', () => ({
  DebugView: () => <section aria-label="Debug" />,
}))

vi.mock('../hooks/use-vrm-tracking', () => ({
  useVRMTracking: () => ({
    follower: { recenter: mocks.recenter },
    isTracking: false,
    isInitializing: false,
    isWaitingForVideo: mocks.isWaitingForVideo,
    error: mocks.trackingError,
  }),
}))

vi.mock('../hooks/use-vrm-loader', () => ({
  useVRMLoader: () => ({
    vrm: mocks.loader.vrm,
    loading: false,
    error: mocks.loader.error,
    // A plain function. A vi.fn() attaches handlers to the promises it returns, which hides unhandled rejections.
    loadFromFile: () => (mocks.importError ? Promise.reject(mocks.importError) : Promise.resolve()),
    loadFromStorage: mocks.loadFromStorage,
    lastSavedId: mocks.loader.lastSavedId,
  }),
}))

vi.mock('../lib/vrm/vrm-storage', () => ({
  listVRMs: vi.fn(() => Promise.resolve([])),
  deleteVRM: vi.fn(() => Promise.resolve()),
  updateThumbnail: vi.fn(() => Promise.resolve()),
}))

vi.mock(import('../stores/settings-store'), async (importOriginal) => {
  const { useSettingsStore } = await importOriginal()
  return { useSettingsStore: Object.assign(
    () => ({ ...useSettingsStore(), ...mocks.settings }), useSettingsStore,
  ) }
})

describe('HomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.loader = { vrm: null, lastSavedId: null, error: null }
    mocks.settings = {}
    mocks.props = {}
    mocks.importError = null
    mocks.cameraError = null
    mocks.trackingError = null
    mocks.isWaitingForVideo = false
    mocks.supported = true
    useSettingsStore.setState(useSettingsStore.getInitialState())
    useTrackingStore.setState(useTrackingStore.getInitialState())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should render AvatarScene component', () => {
    render(<HomePage />)

    expect(screen.getByTestId('avatar-scene')).toBeInTheDocument()
  })

  it('should render SettingsPanel component', () => {
    render(<HomePage />)

    expect(screen.getByTestId('settings-panel')).toBeInTheDocument()
  })

  it('should wrap content in CameraProvider', () => {
    render(<HomePage />)

    expect(screen.getByTestId('camera-provider')).toBeInTheDocument()
  })

  it('should render BackgroundSettings component', () => {
    render(<HomePage />)

    expect(screen.getByTestId('background-settings')).toBeInTheDocument()
  })

  it('shows the unsupported-browser message when a required feature is missing', () => {
    mocks.supported = false
    render(<HomePage />)

    expect(screen.getByText('Browser Not Supported')).toBeInTheDocument()
    expect(screen.queryByTestId('camera-provider')).not.toBeInTheDocument()
  })

  it('hydrates server HTML without a mismatch', async () => {
    // The server has no document or navigator.mediaDevices, so the support check fails there.
    mocks.supported = false
    const container = document.createElement('div')
    container.innerHTML = renderToString(<HomePage />)
    document.body.appendChild(container)
    onTestFinished(() => container.remove())
    mocks.supported = true

    const onRecoverableError = vi.fn()
    let root: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      root = hydrateRoot(container, <HomePage />, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container.querySelector('[data-testid="avatar-scene"]')).not.toBeNull()
    act(() => root!.unmount())
  })

  it('shows a VRM load error as an alert', () => {
    mocks.loader.error = new Error('File does not contain VRM data. Please provide a valid VRM file.')
    render(<HomePage />)

    expect(screen.getByRole('alert')).toHaveTextContent('File does not contain VRM data')
  })

  it('announces a camera failure without blocking pointer input', () => {
    mocks.isWaitingForVideo = true
    const { rerender } = render(<HomePage />)
    expect(screen.getByText('Waiting for camera...')).toBeInTheDocument()

    mocks.cameraError = new DOMException('Permission denied', 'NotAllowedError')
    rerender(<HomePage />)

    expect(screen.getByRole('alert')).toHaveTextContent('Camera error: Permission denied')
    expect(screen.getByRole('alert')).toHaveTextContent(/check your browser's camera permissions/i)
    expect(screen.getByRole('alert')).toHaveStyle({ pointerEvents: 'none' })
    expect(screen.getByRole('button', { name: 'Hide panel (P)' })).toBeVisible()
    expect(screen.queryByText('Waiting for camera...')).not.toBeInTheDocument()
  })

  it('shows an independent tracking failure alongside camera denial', () => {
    mocks.cameraError = new DOMException('Permission denied', 'NotAllowedError')
    mocks.trackingError = new Error('MediaPipe could not initialize')
    render(<HomePage />)

    expect(screen.getByRole('alert')).toHaveTextContent('Camera error: Permission denied')
    expect(screen.getByText('Tracking error: MediaPipe could not initialize')).toBeVisible()
  })

  it('shows footage tracking errors while ignoring an unused camera failure', () => {
    const originalUrl = window.location.href
    window.history.replaceState(null, '', '?footage=1')
    onTestFinished(() => window.history.replaceState(null, '', originalUrl))
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    mocks.cameraError = new Error('Requested device not found')
    mocks.trackingError = new Error('Video did not become ready within 30000ms')

    render(<HomePage />)

    expect(screen.queryByText(/Requested device not found/)).not.toBeInTheDocument()
    expect(screen.getByText('Tracking error: Video did not become ready within 30000ms')).toBeInTheDocument()
  })

  it('toggles the settings panel with P and the debug view with D', () => {
    render(<HomePage />)
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Debug' })).toBeNull()

    act(() => { fireEvent.keyDown(window, { key: 'p' }) })
    expect(screen.queryByTestId('settings-panel')).toBeNull()
    act(() => { fireEvent.keyDown(window, { key: 'd' }) })
    expect(screen.getByRole('region', { name: 'Debug' })).toBeInTheDocument()

    act(() => { fireEvent.keyDown(window, { key: 'P', shiftKey: true }) })
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument()
    act(() => { fireEvent.keyDown(window, { key: 'D', shiftKey: true }) })
    expect(screen.queryByRole('region', { name: 'Debug' })).toBeNull()
  })

  it('ignores shortcut keys pressed with a modifier', () => {
    render(<HomePage />)
    const debugToggle = screen.getByRole('button', { name: 'Debug (D)' })
    debugToggle.focus()

    for (const modifier of ['metaKey', 'ctrlKey', 'altKey']) {
      expect(fireEvent.keyDown(debugToggle, { key: 'd', [modifier]: true })).toBe(true)
      expect(debugToggle).toHaveAttribute('aria-pressed', 'false')
    }
  })

  it.each([
    { role: 'checkbox', name: 'Follow position', nativeKey: ' ' },
    { role: 'slider', name: /^Light:/, nativeKey: 'ArrowRight' },
  ])('keeps shortcuts and native keys available on a focused $role', async ({ role, name, nativeKey }) => {
    await act(async () => { render(<HomePage />) })
    const control = screen.getByRole(role, { name })
    const debugToggle = screen.getByRole('button', { name: 'Debug (D)' })

    control.focus()
    expect(control).toHaveFocus()
    expect(fireEvent.keyDown(control, { key: nativeKey })).toBe(true)
    expect(debugToggle).toHaveAttribute('aria-pressed', 'false')

    act(() => { expect(fireEvent.keyDown(control, { key: 'd' })).toBe(true) })
    expect(debugToggle).toHaveAttribute('aria-pressed', 'true')
    expect(control).toHaveFocus()
  })

  it('leaves shortcut letters to editable fields and select typeahead', async () => {
    await act(async () => {
      render(
        <>
          <HomePage />
          <input aria-label="Text field" />
          <input type="number" aria-label="Number field" />
          <textarea aria-label="Notes" />
          <select aria-label="Preset"><option>Portrait</option></select>
          <div contentEditable suppressContentEditableWarning tabIndex={0} aria-label="Editor"><span>Editable text</span></div>
        </>,
      )
    })
    const editor = screen.getByLabelText('Editor')
    const editableChild = screen.getByText('Editable text')
    Object.defineProperty(editableChild, 'isContentEditable', { value: true })
    const debugToggle = screen.getByRole('button', { name: 'Debug (D)' })

    for (const label of ['Text field', 'Number field', 'Notes', 'Preset', 'Editor']) {
      const field = screen.getByLabelText(label)
      field.focus()
      expect(field).toHaveFocus()
      expect(fireEvent.keyDown(field === editor ? editableChild : field, { key: 'd' })).toBe(true)
      expect(debugToggle).toHaveAttribute('aria-pressed', 'false')
    }
  })

  it('captures a thumbnail from the avatar scene for each newly saved VRM', async () => {
    mocks.loader = { vrm: { name: 'a' }, lastSavedId: 1, error: null }
    const { rerender } = render(<HomePage />)
    await waitFor(() => expect(updateThumbnail).toHaveBeenCalledWith(1, expect.any(Blob)))
    expect(mocks.captureThumbnail).toHaveBeenCalledTimes(1)

    // An imported VRM renders before its save finishes, so lastSavedId still names the previous VRM.
    const vrmB = { name: 'b' }
    mocks.loader = { vrm: vrmB, lastSavedId: 1, error: null }
    rerender(<HomePage />)
    mocks.loader = { vrm: vrmB, lastSavedId: 2, error: null }
    rerender(<HomePage />)

    await waitFor(() => expect(updateThumbnail).toHaveBeenCalledWith(2, expect.any(Blob)))
    expect(updateThumbnail).toHaveBeenCalledTimes(2)
  })

  it('handles a failed VRM import without an unhandled rejection', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    onTestFinished(() => {
      process.off('unhandledRejection', unhandled)
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    mocks.importError = new Error('File does not contain VRM data.')
    render(<HomePage />)

    // Braces discard the return value. act() would attach a handler to a returned promise.
    act(() => {
      mocks.props.settingsPanel!.onVRMImport!(new File(['x'], 'bad.vrm'))
    })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(unhandled).not.toHaveBeenCalled()
  })

  it('warns and forgets the last VRM when the startup load fails', async () => {
    const failure = new Error('VRM 7 not found')
    const setLastVrmId = vi.fn()
    mocks.settings = { lastVrmId: 7, setLastVrmId }
    mocks.loadFromStorage.mockRejectedValueOnce(failure)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    render(<HomePage />)

    await waitFor(() => expect(warn).toHaveBeenCalledWith(expect.any(String), failure))
    expect(setLastVrmId).toHaveBeenCalledWith(null)
  })

  it('keeps the newly saved background when the initial read finishes late', async () => {
    const pending = Promise.withResolvers<Blob>()
    vi.mocked(loadBackground).mockReturnValueOnce(pending.promise)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:new')
    render(<HomePage />)
    await act(async () => {
      mocks.props.background!.onChange({ type: 'image', imageFile: new File(['new'], 'new.png') })
    })
    await act(async () => pending.resolve(new Blob(['old'])))
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('avatar-scene')).toHaveAttribute('data-background-image-url', 'blob:new')
  })

  it('keeps the restored image on quota failure and releases each URL when done', async () => {
    vi.mocked(loadBackground).mockResolvedValueOnce(new Blob(['old']))
    vi.mocked(saveBackground).mockRejectedValueOnce(new DOMException('', 'QuotaExceededError'))
    vi.spyOn(URL, 'createObjectURL').mockReturnValueOnce('blob:old').mockReturnValueOnce('blob:new')
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const { unmount } = render(<HomePage />)
    const scene = screen.getByTestId('avatar-scene')
    await waitFor(() => expect(scene).toHaveAttribute('data-background-image-url', 'blob:old'))
    const upload = () => act(async () => {
      mocks.props.background!.onChange({ type: 'image', imageFile: new File(['new'], 'new.png') })
    })
    await upload()
    expect(screen.getByRole('alert')).toHaveTextContent('Not enough browser storage')
    expect(scene).toHaveAttribute('data-background-image-url', 'blob:old')
    expect(revoke).not.toHaveBeenCalled()
    await upload()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(revoke).toHaveBeenCalledWith('blob:old')
    unmount()
    expect(revoke).toHaveBeenCalledWith('blob:new')
  })
})

it('recenters from the camera panel or unmodified R without intercepting browser shortcuts', () => {
  render(<HomePage />)
  fireEvent.click(screen.getByRole('button', { name: /recenter/i }))
  fireEvent.keyDown(window, { key: 'R' })
  for (const modifier of ['metaKey', 'ctrlKey', 'altKey']) fireEvent.keyDown(window, { key: 'r', [modifier]: true })
  expect(mocks.recenter).toHaveBeenCalledTimes(2)
})
