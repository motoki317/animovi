import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { useCamera } from './use-camera'

const mockGetUserMedia = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperty(global.navigator, 'mediaDevices', {
    value: { getUserMedia: mockGetUserMedia },
    writable: true,
  })
})

function makeStream() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() })
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream
  return { stream, track }
}

describe('useCamera', () => {
  it('provides an error when camera access is denied', async () => {
    mockGetUserMedia.mockRejectedValue(new Error('Permission denied'))

    const { result } = renderHook(() => useCamera())

    await waitFor(() => expect(result.current.error?.message).toBe('Permission denied'))
    expect(result.current.stream).toBeNull()
  })

  it('provides the stream and stops its tracks on unmount', async () => {
    const { stream, track } = makeStream()
    mockGetUserMedia.mockResolvedValue(stream)

    const { result, unmount } = renderHook(() => useCamera())
    await waitFor(() => expect(result.current.stream).toBe(stream))
    expect(track.stop).not.toHaveBeenCalled()
    unmount()

    expect(track.stop).toHaveBeenCalled()
  })

  it('provides an error when the camera is disconnected', async () => {
    const { stream, track } = makeStream()
    mockGetUserMedia.mockResolvedValue(stream)
    const { result } = renderHook(() => useCamera())
    await waitFor(() => expect(result.current.stream).toBe(stream))

    act(() => void track.dispatchEvent(new Event('ended')))

    expect(result.current.error?.message).toBe('The camera stopped.')
  })

  it('stops a stream that arrives after unmount', async () => {
    const { stream, track } = makeStream()
    const pending = Promise.withResolvers<MediaStream>()
    mockGetUserMedia.mockReturnValue(pending.promise)

    const { unmount } = renderHook(() => useCamera())
    unmount()
    pending.resolve(stream)

    await waitFor(() => expect(track.stop).toHaveBeenCalled())
  })
})
