import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { HOLISTIC_MODEL_PATH, FACE_MODEL_PATH } from '../src/lib/mediapipe/constants.ts'

// Run from the repo root: node scripts/extract-fixtures.mjs <clip-directory> [output-directory]
const [, , input, output = 'src/lib/__fixtures__'] = process.argv
if (!input) throw new Error('Pass the directory containing test.mp4 and test2.mp4')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: false })
try {
  const page = await browser.newPage()
  // Intercept the page and installed MediaPipe files so the clips never need a web server.
  await page.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return path === '/'
      ? route.fulfill({ contentType: 'text/html', body: '<input type="file">' })
      : route.fulfill({ path: join('node_modules/@mediapipe/tasks-vision', path) })
  })
  for (const clip of ['test', 'test2']) {
    await page.goto('http://localhost/')
    await page.locator('input').setInputFiles(join(input, `${clip}.mp4`))
    const fixture = await page.evaluate(
      async ({ holisticModel, faceModel }) => {
        const mp = await import('/vision_bundle.mjs')
        const vision = await mp.FilesetResolver.forVisionTasks('/wasm')
        const options = (modelAssetPath) => ({
          baseOptions: { modelAssetPath, delegate: 'GPU' },
          runningMode: 'VIDEO',
          outputFaceBlendshapes: true,
        })
        const holistic = await mp.HolisticLandmarker.createFromOptions(vision, options(holisticModel))
        const face = await mp.FaceLandmarker.createFromOptions(vision, {
          ...options(faceModel),
          outputFacialTransformationMatrixes: true,
        })
        const video = document.createElement('video')
        video.muted = true
        const waitForVideo = (event, start) =>
          new Promise((resolve, reject) => {
            video.addEventListener(event, resolve, { once: true })
            video.onerror = () => reject(new Error(video.error?.message || 'Cannot decode clip'))
            start()
          })
        await waitForVideo('loadeddata', () => {
          video.src = URL.createObjectURL(document.querySelector('input').files[0])
        })
        const faceIds = [
          33, 133, 263, 362, 168, 1, 2, 10, 234, 454, 159, 145, 386, 374, 468, 469, 470, 471, 472, 473, 474, 475,
          476, 477,
        ]
        const poseIds = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24]
        const pick = (points, ids, visibility) =>
          points
            ? ids.map((i) => {
                const { x, y, z, visibility: v } = points[i]
                return visibility ? [x, y, z, v] : [x, y, z]
              })
            : null
        const frames = []
        let channels = []
        for (let i = 0; i / 15 < video.duration; i++) {
          const t = i / 15
          await waitForVideo('seeked', () => {
            video.currentTime = t
          })
          const h = holistic.detectForVideo(video, 1000 + t * 1000)
          const f = face.detectForVideo(video, 1000 + t * 1000)
          const categories = h.faceBlendshapes[0]?.categories
          const scores = categories && Object.fromEntries(categories.map((c) => [c.categoryName, c.score]))
          if (!channels.length && scores) channels = Object.keys(scores)
          frames.push({
            time: video.currentTime,
            width: video.videoWidth,
            height: video.videoHeight,
            face: pick(h.faceLandmarks[0], faceIds, false),
            pose: pick(h.poseLandmarks[0], poseIds, true),
            poseWorld: pick(h.poseWorldLandmarks[0], poseIds, true),
            blendshapes: scores ? channels.map((c) => scores[c]) : null,
            matrix: f.facialTransformationMatrixes[0]?.data ?? null,
          })
        }
        holistic.close()
        face.close()
        return { faceIds, poseIds, channels, frames }
      },
      { holisticModel: HOLISTIC_MODEL_PATH, faceModel: FACE_MODEL_PATH },
    )
    const text = JSON.stringify(fixture, (_, v) => (typeof v === 'number' ? Number(v.toFixed(4)) : v))
    await writeFile(join(output, `${clip}.json`), text + '\n')
    console.log(`${clip}: ${fixture.frames.length} frames, ${text.length + 1} bytes`)
  }
} finally {
  await browser.close()
}
