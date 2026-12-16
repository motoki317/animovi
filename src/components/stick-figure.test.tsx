/**
 * jsdom has no WebGL context, so these tests mock WebGLRenderer, OrbitControls, and
 * the skeleton renderer. They check the React wiring and the GPU resource lifecycle.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { StrictMode } from 'react'
import { useTrackingStore } from '../stores/tracking-store'

vi.mock('three/addons/controls/OrbitControls.js', () => {
  class MockOrbitControls {
    enableDamping = true
    enablePan = false
    enabled = true
    update = vi.fn()
    dispose = vi.fn()
  }
  return { OrbitControls: MockOrbitControls }
})

vi.mock('../lib/debug/skeleton-renderer', () => ({
  createSkeletonRenderer: vi.fn(() => ({
    group: {
      add: vi.fn(),
      scale: { setScalar: vi.fn() },
    },
    update: vi.fn(),
    dispose: vi.fn(),
  })),
}))

const rendererInstances = vi.hoisted(
  () => [] as { domElement: HTMLCanvasElement; dispose: () => void; forceContextLoss: () => void }[],
)

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>()
  class MockWebGLRenderer {
    domElement = document.createElement('canvas')
    setPixelRatio = vi.fn()
    setSize = vi.fn()
    render = vi.fn()
    dispose = vi.fn()
    forceContextLoss = vi.fn()

    constructor() {
      rendererInstances.push(this)
    }
  }
  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
  }
})

import { StickFigure } from './stick-figure'

it('flags opposite-signed local angles rather than treating them as equal', () => {
  useTrackingStore.setState({ debugData: {
    counts: { face: 0, pose: 0, leftHand: 0, rightHand: 0 },
    appliedRotations: { head: { raw: { x: 0.4, y: 0, z: 0 }, applied: { x: -0.4, y: 0, z: 0 } } },
  } })
  render(<StickFigure vrm={null} />)
  expect(screen.getByText('-23°')).toHaveStyle({ color: '#f87171' })
})

describe('StickFigure GPU lifecycle', () => {
  beforeEach(() => {
    cleanup()
    rendererInstances.length = 0
    useTrackingStore.setState({ debugData: null })
  })

  it('renders with live renderers after a StrictMode remount', () => {
    render(
      <StrictMode>
        <StickFigure vrm={null} />
      </StrictMode>
    )

    const canvases = [...document.querySelectorAll('canvas')]
    expect(canvases).toHaveLength(2)
    for (const canvas of canvases) {
      const owner = rendererInstances.find((r) => r.domElement === canvas)
      expect(owner?.dispose).not.toHaveBeenCalled()
    }
  })

  it('releases every WebGL context on close', () => {
    const { unmount } = render(<StickFigure vrm={null} />)
    unmount()

    expect(rendererInstances.length).toBeGreaterThan(0)
    for (const renderer of rendererInstances) {
      expect(renderer.forceContextLoss).toHaveBeenCalled()
    }
  })
})
