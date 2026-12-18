import { test, expect, type Page } from '@playwright/test'

// VRM 1.0 requires these humanoid bones. Each entry is [bone, parent, offset].
const BONES: Array<[string, string | null, [number, number, number]]> = [
  ['hips', null, [0, 1, 0]],
  ['spine', 'hips', [0, 0.1, 0]],
  ['head', 'spine', [0, 0.5, 0]],
  ['leftUpperArm', 'spine', [0.2, 0.35, 0]],
  ['leftLowerArm', 'leftUpperArm', [0.25, 0, 0]],
  ['leftHand', 'leftLowerArm', [0.25, 0, 0]],
  ['rightUpperArm', 'spine', [-0.2, 0.35, 0]],
  ['rightLowerArm', 'rightUpperArm', [-0.25, 0, 0]],
  ['rightHand', 'rightLowerArm', [-0.25, 0, 0]],
  ['leftUpperLeg', 'hips', [0.1, -0.05, 0]],
  ['leftLowerLeg', 'leftUpperLeg', [0, -0.45, 0]],
  ['leftFoot', 'leftLowerLeg', [0, -0.45, 0]],
  ['rightUpperLeg', 'hips', [-0.1, -0.05, 0]],
  ['rightLowerLeg', 'rightUpperLeg', [0, -0.45, 0]],
  ['rightFoot', 'rightLowerLeg', [0, -0.45, 0]],
]

type Shape = 'triangle' | 'step'

function minimalVrm(shape?: Shape): Buffer {
  const index = new Map(BONES.map(([name], i) => [name, i]))
  const nodes = BONES.map(([name, , translation]) => ({
    name,
    translation,
    ...(shape && name === 'head' && { mesh: 0 }),
    children: BONES.filter(([, parent]) => parent === name).map(([child]) => index.get(child)!),
  }))
  // Put a smaller copy just in front of the triangle, within the AO radius.
  const step = shape === 'step' ? [{ mesh: 0, translation: [0, 0.08, 0.012], scale: [0.5, 0.5, 0.5] }] : []
  if (step.length) nodes[index.get('head')!].children.push(nodes.length)
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [...nodes, ...step],
    ...(shape && {
      buffers: [{ byteLength: 36, uri: `data:application/octet-stream;base64,${Buffer.from(
        new Float32Array([-0.25, 0, 0, 0.25, 0, 0, 0, 0.4, 0]).buffer,
      ).toString('base64')}` }],
      bufferViews: [{ buffer: 0, byteLength: 36 }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-0.25, 0, 0], max: [0.25, 0.4, 0] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
      materials: [{ doubleSided: true, extensions: { KHR_materials_unlit: {} }, pbrMetallicRoughness: { baseColorFactor: [0.22, 0.22, 0.22, 1] } }],
    }),
    extensionsUsed: shape ? ['VRMC_vrm', 'KHR_materials_unlit'] : ['VRMC_vrm'],
    extensions: {
      VRMC_vrm: {
        specVersion: '1.0',
        meta: {
          name: 'e2e',
          authors: ['animovi'],
          // three-vrm rejects any other license URL by default.
          licenseUrl: 'https://vrm.dev/licenses/1.0/',
        },
        humanoid: {
          humanBones: Object.fromEntries(BONES.map(([name], i) => [name, { node: i }])),
        },
      },
    },
  }

  // GLB chunks are 4-byte aligned. JSON chunks pad with spaces.
  let chunk = Buffer.from(JSON.stringify(json))
  chunk = Buffer.concat([chunk, Buffer.alloc((4 - (chunk.length % 4)) % 4, ' ')])
  const header = Buffer.alloc(20)
  header.writeUInt32LE(0x46546c67, 0) // "glTF"
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(20 + chunk.length, 8)
  header.writeUInt32LE(chunk.length, 12)
  header.writeUInt32LE(0x4e4f534a, 16) // "JSON"
  return Buffer.concat([header, chunk])
}

// Next.js adds an empty role="alert" route announcer outside <main>.
const importAlerts = (page: Page) =>
  page.getByRole('main').getByRole('alert').filter({ hasNotText: /^Camera error:/ })

test.describe('VRM Loading E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('avatar-scene')).toBeVisible()
  })

  test('loads a VRM file and adds it to the gallery', async ({ page }) => {
    await page.getByTestId('vrm-file-input').setInputFiles({
      name: 'minimal.vrm',
      mimeType: 'application/octet-stream',
      buffer: minimalVrm(),
    })

    await expect(page.getByTestId('vrm-gallery')).toBeVisible()
    await expect(page.getByTestId(/^vrm-gallery-item-/)).toHaveCount(1)
    await expect(importAlerts(page)).toHaveCount(0)
  })

  test('shows an error for an invalid file', async ({ page }) => {
    await page.getByTestId('vrm-file-input').setInputFiles({
      name: 'invalid.vrm',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('not a valid vrm file'),
    })

    await expect(importAlerts(page)).toContainText('VRM load error')
  })
})

test('the bundled worker reports a detector initialization failure without a camera or CDN', async ({ page, context }) => {
  await context.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.addEventListener('message', ({ data }) => {
          if (data.type === 'error') document.documentElement.dataset.workerError = data.message
        })
      }
    }
  })
  await page.goto('/?footage=1')
  await page.getByTestId('vrm-file-input').setInputFiles({
    name: 'minimal.vrm', mimeType: 'application/octet-stream', buffer: minimalVrm(),
  })
  await expect(page.locator('html')).toHaveAttribute('data-worker-error', /.+/)
})

test('restores the user camera when the last VRM loads', async ({ page }) => {
  await page.goto('/')
  await page
    .getByTestId('vrm-file-input')
    .setInputFiles({ name: 'minimal.vrm', mimeType: 'application/octet-stream', buffer: minimalVrm() })
  await expect(page.getByTestId(/^vrm-gallery-item-/)).toHaveCount(1)
  const scene = page.getByTestId('avatar-scene')
  const applied = () => scene.getAttribute('data-camera-framing')
  await expect.poll(applied).toBeTruthy()
  const defaultShot = await applied()
  const height = page.getByRole('slider', { name: /Height/ })
  const distance = page.getByRole('slider', { name: /Distance/ })
  await distance.press('End')
  const userDistance = Number(await distance.inputValue())
  await height.press('Home')
  await height.press('ArrowRight')
  const userHeight = await height.inputValue()
  await page.mouse.move(550, 250)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(580, 250, { steps: 10 })
  await page.mouse.up({ button: 'right' })
  await page.mouse.down()
  await page.mouse.move(640, 280, { steps: 10 })
  await page.mouse.up()
  await page.mouse.wheel(0, -90)
  const stored = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('animovi-settings')!).state.cameraFraming)
  await expect.poll(async () => (await stored())?.azimuth ?? 0).not.toBe(0)
  await expect.poll(async () => JSON.stringify(await stored()) === await applied()).toBe(true)
  const settled = JSON.parse((await applied())!)
  expect(settled.distance).toBeLessThan(userDistance)
  expect(Math.abs(settled.offset[0])).toBeGreaterThan(0.01)
  await page.reload()
  await expect(height).toHaveValue(userHeight)
  await expect.poll(applied).toBeTruthy()
  const restored = JSON.parse((await applied())!)
  for (const key of ['azimuth', 'polar', 'distance']) expect(restored[key]).toBeCloseTo(settled[key], 4)
  settled.offset.forEach((v: number, i: number) => expect(restored.offset[i]).toBeCloseTo(v, 4))
  await page.getByRole('button', { name: 'Reset view' }).click()
  expect(await stored()).toBeNull()
  await page.reload()
  await expect.poll(applied).toBe(defaultShot)
})

test('flushes an orbit when navigation starts at pointerup', async ({ page }) => {
  await page.goto('/')
  await page
    .getByTestId('vrm-file-input')
    .setInputFiles({ name: 'minimal.vrm', mimeType: 'application/octet-stream', buffer: minimalVrm() })
  await expect(page.getByTestId(/^vrm-gallery-item-/)).toHaveCount(1)
  const scene = page.getByTestId('avatar-scene')
  await expect(scene).toHaveAttribute('data-camera-framing', /distance/)
  await page.mouse.move(550, 250)
  await page.mouse.down()
  await page.mouse.move(615, 250, { steps: 10 })
  await page.evaluate(() => {
    window.addEventListener('pagehide', () => {
      sessionStorage.setItem(
        'last-view',
        document.querySelector<HTMLElement>('[data-camera-framing]')!.dataset.cameraFraming!
      )
    })
    document.addEventListener('pointerup', () => location.reload(), { once: true })
  })
  await Promise.all([page.waitForEvent('domcontentloaded'), page.mouse.up()])
  await expect(scene).toHaveAttribute('data-camera-framing', /distance/)
  const last = await page.evaluate(() => JSON.parse(sessionStorage.getItem('last-view')!))
  expect(Math.abs(last.azimuth)).toBeGreaterThan(0.05)
  expect(JSON.parse((await scene.getAttribute('data-camera-framing'))!).azimuth).toBeCloseTo(last.azimuth, 4)
})

async function renderShape(page: Page, shape: Shape) {
  await page.setViewportSize({ width: 640, height: 480 })
  await page.goto('/')
  await page.getByTestId('vrm-file-input').setInputFiles({ name: `${shape}.vrm`, mimeType: 'application/octet-stream', buffer: minimalVrm(shape) })
  await page.getByRole('radio', { name: 'Transparent (OBS)' }).check()
  const strength = page.getByRole('slider', { name: /^Ambient occlusion:/ })
  const sample = () => page.getByTestId('avatar-scene').locator('canvas').evaluate(async (canvas: HTMLCanvasElement) => {
    await new Promise(requestAnimationFrame)
    const gl = canvas.getContext('webgl2')!
    const pixels = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    let edges = 0, red = 0, darkest = 255, brightest = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3]
      if (alpha === 255) {
        darkest = Math.min(darkest, pixels[i])
        brightest = Math.max(brightest, pixels[i])
      } else if (alpha > 0) {
        edges++
        red += pixels[i] * 255 / alpha
      }
    }
    return { background: pixels[3], edges, edgeColor: red / edges, darkest, brightest }
  })
  return { strength, sample }
}

test('preserves partial coverage over a transparent background with AO on', async ({ page }) => {
  const { strength, sample } = await renderShape(page, 'triangle')
  let baseline: Awaited<ReturnType<typeof sample>>
  await expect.poll(async () => { baseline = await sample(); return baseline.edges }).toBeGreaterThan(20)
  await strength.press('ArrowRight')
  await expect.poll(async () => {
    const { background, edges, edgeColor } = await sample()
    return background === 0 && edges === baseline.edges && Math.abs(edgeColor - baseline.edgeColor) < 4
  }).toBe(true)
})

test('stronger ambient occlusion darkens the recess without dimming the whole avatar', async ({ page }) => {
  const { strength, sample } = await renderShape(page, 'step')
  // Both faces use the same unlit material. Only occlusion should separate their colors.
  const contrast = async () => {
    const { darkest, brightest } = await sample()
    return brightest > 0 ? brightest - darkest : NaN
  }
  await strength.press('End')
  await expect.poll(contrast).toBeGreaterThan(10)
  await strength.fill('0.05')
  await expect.poll(contrast).toBeLessThan(3)
  await strength.press('Home')
  await expect.poll(contrast).toBe(0)
})
