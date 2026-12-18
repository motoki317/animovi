import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { frameOutcomes, gpuProfiler, renderProfiler, trackingProfiler } from '../lib/perf/profiler-instances'
import { useSettingsStore } from '../stores/settings-store'
import { useTrackingStore } from '../stores/tracking-store'
import { DebugView } from './debug-view'

beforeEach(() => {
  frameOutcomes.reset()
  gpuProfiler.reset()
  renderProfiler.reset()
  trackingProfiler.reset()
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
  trackingProfiler.record('mediapipe', 154)
  render(<DebugView vrm={null} />)
  expect(screen.getByText('10 fps = 100.0 ms')).toBeVisible()
  const stage = screen.getByRole('meter', { name: 'mediapipe' })
  expect(stage).toHaveAttribute('aria-valuenow', stage.getAttribute('aria-valuemax'))
  expect(stage).toHaveAttribute('aria-valuetext', '154.0 ms of 100.0 ms, over budget, max 154.0 ms')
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

it('separates measured throughput, latency and skipped ticks from the configured FPS without a GPU timer', () => {
  useSettingsStore.setState({ drawingFps: 120 })
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  onTestFinished(() => clock.mockRestore())
  const now = 980
  frameOutcomes.result(1, now - 100, now - 40)
  frameOutcomes.draw(now)
  frameOutcomes.count('fence', now)
  render(<DebugView vrm={null} />)
  const outcomes = screen.getByRole('region', { name: 'Frame outcomes' })
  expect(outcomes).toHaveTextContent('1 results/s')
  expect(outcomes).toHaveTextContent('1 draws/s')
  expect(outcomes).toHaveTextContent(/Pose age.*100 ms.*p95 100 ms/)
  expect(outcomes).toHaveTextContent('GPU busy 1')
  expect(screen.getByText('120 fps = 8.3 ms')).toBeVisible()
  expect(screen.getByRole('img', { name: 'GPU render not measured' })).toBeVisible()
})
