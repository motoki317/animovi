import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { gpuProfiler, renderProfiler, trackingProfiler } from '../lib/perf/profiler-instances'
import { useSettingsStore } from '../stores/settings-store'
import { useTrackingStore } from '../stores/tracking-store'
import { DebugView } from './debug-view'

beforeEach(() => {
  useTrackingStore.setState({ debugData: null, pipelineState: 'idle', pipelineStatus: null, error: null })
  useSettingsStore.setState({ trackingFps: 10 })
})

it('shows the attempted delegate and last failure even without a frame', () => {
  useTrackingStore.setState({
    pipelineState: 'error',
    error: new Error('CPU graph refused'),
    pipelineStatus: { transport: 'main', delegate: 'CPU', landmarker: 'face', degradedReason: 'GPU graph refused' },
  })
  render(<DebugView vrm={null} />)
  expect(screen.getByText(/main · CPU · face/)).toBeVisible()
  expect(screen.getByText('Fallback: GPU graph refused')).toBeVisible()
  expect(screen.getByText('CPU graph refused')).toBeVisible()
})

it('measures each stage against the frame budget of the target rate', () => {
  trackingProfiler.record('mediapipe', 150)
  render(<DebugView vrm={null} />)
  expect(screen.getByText('10 fps = 100.0 ms')).toBeVisible()
  expect(screen.getByRole('meter', { name: 'mediapipe' })).toHaveAttribute('aria-valuetext', '150.0 ms of 100.0 ms, over budget, max 150.0 ms')
})

it('compares average frame work, not frame intervals, to the budget and shows the peak', () => {
  trackingProfiler.record('frame', 15)
  trackingProfiler.record('frame', 25)
  useSettingsStore.setState({ drawingFps: null })
  renderProfiler.markFrame(0)
  renderProfiler.markFrame(10)
  renderProfiler.record('frame', 10.5)
  render(<DebugView vrm={null} />)
  const frames = screen.getAllByRole('meter', { name: 'frame' })
  expect(frames).toHaveLength(2)
  expect(frames[0]).toHaveAttribute('aria-valuetext', '20.0 ms of 100.0 ms, max 25.0 ms')
  expect(frames[1]).toHaveAttribute('aria-valuetext', '10.5 ms of 10.0 ms, over budget, max 10.5 ms')
})

it('shows GPU time as not measured, not as zero, until a GPU sample arrives', () => {
  const { unmount } = render(<DebugView vrm={null} />)
  expect(screen.getByRole('img', { name: 'GPU render not measured' })).toBeVisible()
  expect(screen.queryByRole('meter', { name: 'GPU render' })).toBeNull()
  unmount()

  gpuProfiler.record('render', 23)
  render(<DebugView vrm={null} />)
  expect(screen.getByRole('meter', { name: 'GPU render' })).toHaveAttribute('aria-valuetext', expect.stringMatching(/^23\.0 ms of /))
})
