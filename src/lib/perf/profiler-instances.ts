import { FrameOutcomes } from './frame-outcomes'
import { PipelineProfiler } from './pipeline-profiler'

export const frameOutcomes = new FrameOutcomes()
export const trackingProfiler = new PipelineProfiler()
export const renderProfiler = new PipelineProfiler()
export const gpuProfiler = new PipelineProfiler()
