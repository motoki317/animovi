'use client'

import { useEffect, useState, type CSSProperties, type Ref } from 'react'
import type { VRM } from '@pixiv/three-vrm'
import { useTrackingStore } from '../stores/tracking-store'
import { useSettingsStore } from '../stores/settings-store'
import { gpuProfiler, renderProfiler, trackingProfiler } from '../lib/perf/profiler-instances'
import type { PipelineProfiler, StageTiming } from '../lib/perf/pipeline-profiler'
import { frameBudgetMs } from '../lib/perf/frame-budget'
import { STICK_FIGURE_WIDTH, StickFigure } from './stick-figure'

const POLL_INTERVAL_MS = 250
// The axis runs past the budget line so that an overrun shows how far over it is.
const AXIS_SPAN = 1.5
// Frame intervals scatter around the budget even when the loop keeps its target.
const FRAME_SLACK = 1.1
const OK = '#60a5fa'
const OVER = '#f87171'

const stateColors: Record<string, string> = {
  idle: '#888',
  initializing: '#facc15',
  'waiting-video': '#fb923c',
  tracking: '#4ade80',
  error: OVER,
}

export function DebugView({ vrm, followReadout }: { vrm: VRM | null; followReadout?: Ref<HTMLOutputElement> }) {
  const [poseOpen, setPoseOpen] = useState(false)
  const debugData = useTrackingStore((s) => s.debugData)
  const blendshapes = Object.entries(debugData?.blendshapes ?? {})

  return (
    <section aria-label="Debug" style={containerStyle}>
      <TrackingStatus />
      <Timing />
      <output ref={followReadout} aria-live="off" style={{ display: 'block', ...sectionStyle }} />
      <details style={sectionStyle} onToggle={(e) => setPoseOpen(e.currentTarget.open)}>
        <summary>Pose: raw vs applied</summary>
        {poseOpen && <StickFigure vrm={vrm} />}
      </details>
      <details>
        <summary>Blendshapes ({blendshapes.length})</summary>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr) 48px)', gap: '1px 6px', alignItems: 'center' }}>
          {blendshapes.map(([name, score]) => (
            <Bar key={name} label={name} score={score} />
          ))}
        </div>
      </details>
    </section>
  )
}

function TrackingStatus() {
  const pipelineState = useTrackingStore((s) => s.pipelineState)
  const status = useTrackingStore((s) => s.pipelineStatus)
  const error = useTrackingStore((s) => s.error)
  const counts = useTrackingStore((s) => s.debugData?.counts)
  const parts = [
    ['Face', counts?.face],
    ['Pose', counts?.pose],
    ['L.Hand', counts?.leftHand],
    ['R.Hand', counts?.rightHand],
  ] as const

  return (
    <div style={sectionStyle}>
      <div>
        <Dot color={stateColors[pipelineState] ?? '#888'} /> {pipelineState}
        {status && <span style={{ color: '#aaa' }}> · {status.transport} · {status.delegate} · {status.landmarker}</span>}
      </div>
      {status?.degradedReason && <div style={{ color: '#facc15' }}>Fallback: {status.degradedReason}</div>}
      {error && <div style={{ color: OVER }}>{error.message}</div>}
      <div style={{ display: 'flex', gap: '10px' }}>
        {parts.map(([label, count]) => (
          <span key={label} style={{ color: count ? '#fff' : '#666' }}>
            <Dot color={count ? '#4ade80' : '#555'} hollow={!count} label={count ? 'detected' : 'not detected'} /> {label}
          </span>
        ))}
      </div>
    </div>
  )
}

interface LoopSnapshot {
  fps: number
  shortestFrameMs: number | null
  stages: [string, StageTiming][]
}

function snapshot(profiler: PipelineProfiler): LoopSnapshot {
  return { fps: profiler.getFps(), shortestFrameMs: profiler.getShortestFrameMs(), stages: Object.entries(profiler.getTimings()) }
}

function useLoopSnapshots() {
  const read = () => ({ tracking: snapshot(trackingProfiler), drawing: snapshot(renderProfiler), gpu: snapshot(gpuProfiler) })
  const [data, setData] = useState(read)
  useEffect(() => {
    const interval = setInterval(() => setData(read()), POLL_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [])
  return data
}

function Timing() {
  const trackingFps = useSettingsStore((s) => s.trackingFps)
  const drawingFps = useSettingsStore((s) => s.drawingFps)
  const { tracking, drawing, gpu } = useLoopSnapshots()
  const gpuRender = gpu.stages.find(([name]) => name === 'render')?.[1]

  return (
    <div style={{ ...sectionStyle, display: 'grid', gridTemplateColumns: '3ch 10ch 1fr 6ch', gap: '2px 4px', alignItems: 'center' }}>
      <LoopRows title="Tracking" targetFps={trackingFps} loop={tracking} rows={tracking.stages.map(([name, t]) => ({ name, timing: t }))} />
      <LoopRows title="Drawing" targetFps={drawingFps} loop={drawing} rows={[
        ...drawing.stages.map(([name, t]) => ({ group: 'CPU', name, timing: t })),
        { group: 'GPU', name: 'render', timing: gpuRender },
      ]} />
    </div>
  )
}

interface StageRow {
  group?: string
  name: string
  /** Undefined when the stage cannot be measured. */
  timing: StageTiming | undefined
}

function LoopRows({ title, targetFps, loop, rows }: {
  title: string
  targetFps: number | null
  loop: LoopSnapshot
  rows: StageRow[]
}) {
  const budget = frameBudgetMs(targetFps, loop.shortestFrameMs)
  const axis = budget ? budget * AXIS_SPAN : 1
  const frameMs = loop.fps > 0 ? 1000 / loop.fps : undefined

  return (
    <>
      <div style={{ gridColumn: '1 / 3', fontWeight: 600, marginTop: '4px' }}>{title}</div>
      <Track axis={axis} budget={budget}>
        {budget && (
          <span style={{ position: 'absolute', right: `${100 - 100 / AXIS_SPAN}%`, paddingRight: '4px', color: '#aaa', whiteSpace: 'nowrap' }}>
            {targetFps ? `${targetFps} fps` : 'display'} = {budget.toFixed(1)} ms
          </span>
        )}
      </Track>
      <span />

      <StageMeter label="frame" ms={frameMs} budget={budget} axis={axis} isFrame />
      {rows.map(({ group, name, timing }, i) => (
        <StageMeter key={`${group}-${name}`} group={group} showGroup={group !== rows[i - 1]?.group}
          label={name} ms={timing?.avgMs} maxMs={timing?.maxMs} budget={budget} axis={axis} measurable={timing !== undefined || group !== 'GPU'} />
      ))}
    </>
  )
}

function StageMeter({ group, showGroup, label, ms, maxMs, budget, axis, isFrame, measurable = true }: {
  group?: string
  showGroup?: boolean
  label: string
  ms: number | undefined
  maxMs?: number
  budget: number | null
  axis: number
  isFrame?: boolean
  measurable?: boolean
}) {
  const over = budget !== null && ms !== undefined && ms > budget * (isFrame ? FRAME_SLACK : 1)
  const fill = (v: number) => `${Math.min(v / axis, 1) * 100}%`
  const name = group ? `${group} ${label}` : label
  return (
    <>
      <span style={{ color: '#aaa' }}>{showGroup && group}</span>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
      {measurable ? (
        <Track axis={axis} budget={budget} role="meter" aria-label={name}
          aria-valuemin={0} aria-valuemax={axis} aria-valuenow={ms ?? 0}
          aria-valuetext={ms === undefined ? 'no samples' : `${ms.toFixed(1)} ms of ${budget?.toFixed(1) ?? '?'} ms${over ? ', over budget' : ''}`}>
          {ms !== undefined && <div style={{ width: fill(ms), minWidth: ms > 0 ? 1 : 0, height: isFrame ? 10 : 6, background: over ? OVER : OK }} />}
          {maxMs !== undefined && <div style={{ position: 'absolute', left: fill(maxMs), top: 0, bottom: 0, width: 1, background: over ? OVER : OK, opacity: 0.6 }} />}
        </Track>
      ) : (
        <Track axis={axis} budget={budget} role="img" aria-label={`${name} not measured`}
          style={{ background: 'repeating-linear-gradient(135deg, #444 0 3px, transparent 3px 6px)' }} />
      )}
      <span style={{ textAlign: 'right', color: over ? OVER : '#fff' }}>{ms === undefined ? '—' : ms.toFixed(1)}</span>
    </>
  )
}

function Track({ axis, budget, children, style, ...rest }: {
  axis: number
  budget: number | null
  children?: React.ReactNode
  style?: CSSProperties
} & React.AriaAttributes & { role?: string }) {
  return (
    <div {...rest} style={{ position: 'relative', height: 12, display: 'flex', alignItems: 'center', ...style }}>
      {children}
      {budget !== null && (
        <div style={{ position: 'absolute', left: `${(budget / axis) * 100}%`, top: -2, bottom: -2, borderLeft: '1px dashed #fff' }} />
      )}
    </div>
  )
}

function Bar({ label, score }: { label: string; score: number }) {
  return (
    <>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={1} aria-valuenow={score} title={score.toFixed(2)}
        style={{ height: 6, background: 'rgba(255,255,255,0.1)' }}>
        <div style={{ width: `${Math.min(Math.max(score, 0), 1) * 100}%`, height: '100%', background: OK }} />
      </div>
    </>
  )
}

function Dot({ color, hollow, label }: { color: string; hollow?: boolean; label?: string }) {
  return (
    <span role={label ? 'img' : undefined} aria-label={label} style={{
      display: 'inline-block', width: 8, height: 8, borderRadius: '50%', boxSizing: 'border-box',
      background: hollow ? 'transparent' : color, border: `1.5px solid ${color}`,
    }} />
  )
}

const containerStyle: CSSProperties = {
  position: 'fixed',
  top: 10,
  left: 10,
  boxSizing: 'content-box',
  width: STICK_FIGURE_WIDTH,
  maxHeight: 'calc(100vh - 20px)',
  overflowY: 'auto',
  background: 'rgba(0, 0, 0, 0.85)',
  color: '#fff',
  fontFamily: 'ui-monospace, monospace',
  fontSize: '11px',
  lineHeight: 1.5,
  padding: '8px 10px',
  borderRadius: '6px',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  zIndex: 9999,
}

const sectionStyle: CSSProperties = {
  paddingBottom: '6px',
  marginBottom: '6px',
  borderBottom: '1px solid rgba(255, 255, 255, 0.15)',
}
