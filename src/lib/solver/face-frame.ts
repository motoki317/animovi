import { estimateHeadPose } from '../estimation/head-pose'
import type { FaceObservation, Observation } from '../estimation/observation'
import { samplePlacement } from '../estimation/placement'

function gaze(face: FaceObservation) {
  function offset(iris: number, a: number, b: number, axis: 'x' | 'y') {
    if (!face[a] || !face[b] || !face[iris]) return 0
    const start = face[a][axis],
      end = face[b][axis]
    const span = Math.abs(end - start)
    return span > 0 ? (2 * face[iris][axis] - start - end) / span : 0
  }
  const mean = (a: number, b: number) => Math.max(-1, Math.min(1, (a + b) / 2))
  return {
    x: mean(offset(473, 263, 362, 'x'), offset(468, 33, 133, 'x')),
    y: mean(offset(473, 386, 374, 'y'), offset(468, 159, 145, 'y')),
  }
}

export function solveFaceFrame(obs: Observation) {
  const rotation = estimateHeadPose(obs.face)
  return {
    face: rotation ? { rotation, gaze: gaze(obs.face), blendshapes: obs.blendshapes } : null,
    placement: samplePlacement(obs),
  }
}

export type FaceFrame = ReturnType<typeof solveFaceFrame>
