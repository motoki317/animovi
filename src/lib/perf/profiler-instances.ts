/** Module singletons, so the hot loops record and PerformanceOverlay reads the same data. */

import { PipelineProfiler } from './pipeline-profiler'

export const trackingProfiler = new PipelineProfiler(60)

export const renderProfiler = new PipelineProfiler(60)
