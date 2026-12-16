/** Module singletons, so the hot loops record and the debug view reads the same data. */

import { PipelineProfiler } from './pipeline-profiler'

export const trackingProfiler = new PipelineProfiler(60)

export const renderProfiler = new PipelineProfiler(60)

/** GPU time of the render stage, recorded only while the debug view is open. */
export const gpuProfiler = new PipelineProfiler(60)
