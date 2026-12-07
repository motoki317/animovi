import { render, screen } from '@testing-library/react'
import { it, expect } from 'vitest'
import { useTrackingStore } from '../stores/tracking-store'
import { TrackingDebugOverlay } from './tracking-debug-overlay'

it('shows the attempted delegate and last failure even without a frame', () => {
  useTrackingStore.setState({
    debugEnabled: true,
    debugData: null,
    pipelineState: 'error',
    error: new Error('CPU graph refused'),
    pipelineStatus: {
      transport: 'main',
      delegate: 'CPU',
      landmarker: 'face',
      degradedReason: 'GPU graph refused',
    },
  })
  render(<TrackingDebugOverlay />)
  expect(screen.getByText('main · CPU · face')).toBeVisible()
  expect(screen.getByText('Fallback: GPU graph refused')).toBeVisible()
  expect(screen.getByText('CPU graph refused')).toBeVisible()
})

it('lists raw category scores independently of the solved face', () => {
  useTrackingStore.setState({
    debugEnabled: true,
    debugData: {
      blendshapes: [{ categoryName: 'jawOpen', score: 0.42, displayName: '', index: 25 }],
      counts: { face: 478, pose: 0, leftHand: 0, rightHand: 0 },
      solved: null,
      performance: { fps: 30, frameTimeMs: 33 },
      lastUpdateTime: 1,
    },
  })
  render(<TrackingDebugOverlay />)
  expect(screen.getByText('Raw blendshapes (1)')).toBeVisible()
  expect(screen.getByText('jawOpen:0.42')).toBeInTheDocument()
})
