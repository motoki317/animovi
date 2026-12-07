import { render, screen, within } from '@testing-library/react'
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

it('lists filtered scores from the driver', () => {
  useTrackingStore.setState({
    debugEnabled: true,
    debugData: {
      appliedRotations: {
        head: { raw: { x: 0, y: 0, z: 0 }, applied: { x: 0.12, y: -0.34, z: 0.56 } },
        spine: { raw: { x: 0, y: 0, z: 0 }, applied: { x: 0, y: -0.17, z: 0 } },
      },
      blendshapes: { jawOpen: 0.42 },
      counts: { face: 478, pose: 0, leftHand: 0, rightHand: 0 },
      performance: { fps: 30, frameTimeMs: 33 },
      lastUpdateTime: 1,
    },
  })
  render(<TrackingDebugOverlay />)
  expect(screen.getByText('Filtered blendshapes (1)')).toBeVisible()
  expect(within(screen.getByText('head:')).getByText('y:-0.34')).toBeVisible()
  expect(within(screen.getByText('spine:')).getByText('y:-0.17')).toBeVisible()
  expect(screen.getByText('jawOpen:0.42')).toBeInTheDocument()
})
