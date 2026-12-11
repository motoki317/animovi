import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { RawLandmark } from '../tracking/detection'

type Points = [number, number, number, number?][] | null
interface Fixture {
  faceIds: number[]
  poseIds: number[]
  channels: string[]
  frames: {
    time: number
    width: number
    height: number
    face: Points
    pose: Points
    poseWorld: Points
    blendshapes: number[] | null
    matrix: number[] | null
  }[]
}

export function loadFixture(clip: 'test' | 'test2'): Fixture {
  return JSON.parse(readFileSync(join(import.meta.dirname, '../__fixtures__', `${clip}.json`), 'utf8'))
}

function landmarks(ids: number[], points: Points): RawLandmark[] | null {
  if (!points) return null
  const sparse: RawLandmark[] = []
  points.forEach(([x, y, z, visibility], i) => {
    sparse[ids[i]] = { x, y, z, visibility }
  })
  return sparse
}

export function* replay({ faceIds, poseIds, channels, frames }: Fixture) {
  for (const f of frames) {
    yield {
      time: f.time,
      source: { width: f.width, height: f.height },
      face: landmarks(faceIds, f.face),
      pose: landmarks(poseIds, f.pose),
      poseWorld: landmarks(poseIds, f.poseWorld),
      blendshapes: f.blendshapes && Object.fromEntries(f.blendshapes.map((v, i) => [channels[i], v])),
      matrix: f.matrix,
    }
  }
}
