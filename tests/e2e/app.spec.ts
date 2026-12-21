import { test, expect } from '@playwright/test'

test.describe('Animovi E2E', () => {
  test('restores the uploaded background after reload', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('radio', { name: 'Image' }).check()
    await page.getByLabel('Upload Background Image').setInputFiles({
      name: 'background.svg', mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="pink"/></svg>'),
    })
    const scene = page.getByTestId('avatar-scene')
    await expect(scene).toHaveCSS('background-image', /blob:/)
    await page.reload()
    await expect(scene).toHaveCSS('background-image', /blob:/)
  })

  test('should load app and display avatar scene', async ({ page }) => {
    await page.goto('/')

    await expect(page.locator('[data-testid="avatar-scene"]')).toBeVisible()
  })

  test('should display settings panel', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await expect(page.locator('#smoothing')).toBeVisible()
    await expect(page.getByText('Face Tracking')).toBeVisible()
    await expect(page.getByText('Pose Tracking')).toBeVisible()
    await expect(page.getByText('Hand Tracking')).toBeVisible()
  })

  test('reports follow mode and footage time, and remembers off after reload', async ({ page }) => {
    await page.goto('/?footage=/absent.mp4')
    const toggle = page.getByLabel('Follow position')
    await expect(toggle).toBeChecked()
    await page.getByRole('button', { name: 'Debug (D)' }).click()
    const frames = page.getByRole('meter', { name: 'frame' })
    await expect(frames.first()).toHaveAttribute('aria-valuetext', 'no samples')
    await expect(frames.last()).toHaveAttribute('aria-valuetext', /max [\d.]+ ms/)
    await expect(page.locator('output')).toContainText('Follow: calibrating · dolly 1.000 · pan (0.000, 0.000) · video 0.00 s')
    await expect(page.locator('output')).toContainText('az 0.0° · el 0.0° · confidence 0.00')
    const moving = page.getByLabel('Moving camera')
    await expect(moving).not.toBeChecked()
    const position = page.getByRole('slider', { name: /^Position smoothing:/ })
    const angle = page.getByRole('slider', { name: /^Angle smoothing:/ })
    await expect(position).toHaveAccessibleName('Position smoothing: 0.30 s')
    await expect(angle).toHaveAccessibleName('Angle smoothing: 0.80 s')
    await expect(angle).toBeDisabled()
    await position.press('Home')
    await moving.check()
    await angle.press('End')
    await page.reload()
    await expect(position).toHaveValue('0')
    await expect(angle).toHaveValue('2')
    await expect(moving).toBeChecked()
    await page.getByRole('button', { name: 'Debug (D)' }).click()
    await toggle.uncheck()
    await expect(moving).toBeDisabled()
    await expect(position).toBeDisabled()
    await expect(angle).toBeDisabled()
    await expect(page.locator('output')).toContainText('Follow: off')
    await page.reload()
    await expect(toggle).not.toBeChecked()
    await toggle.check()
    await expect(toggle).toBeChecked()
  })

  test('should respond to settings changes', async ({ page }) => {
    await page.goto('/')

    await page.locator('#smoothing').fill('0.8')

    await expect(page.getByText('Smoothing: 0.80', { exact: true })).toBeVisible()
  })

  test('should toggle tracking checkboxes', async ({ page }) => {
    await page.goto('/')

    const faceCheckbox = page.getByLabel('Face Tracking')
    await expect(faceCheckbox).toBeChecked()

    await faceCheckbox.click()

    await expect(faceCheckbox).not.toBeChecked()
  })
})

test('keeps lighting settings across a reload', async ({ page }) => {
  await page.goto('/')
  const light = page.getByRole('slider', { name: /^Light:/ })
  const ambient = page.getByRole('slider', { name: /^Ambient:/ })
  const yaw = page.getByRole('slider', { name: /^Sun yaw:/ })
  const pitch = page.getByRole('slider', { name: /^Sun pitch:/ })
  const shadows = page.getByRole('slider', { name: /^Shadows:/ })
  const ao = page.getByRole('slider', { name: /^Ambient occlusion:/ })
  await expect(ao).toHaveValue('0')
  await shadows.press('Home')
  await shadows.press('ArrowRight')
  await yaw.press('Home')
  await yaw.press('ArrowRight')
  await pitch.press('End')
  await light.press('Home')
  await light.press('ArrowRight')
  await ambient.press('End')
  await ao.press('ArrowRight')
  await page.reload()
  await expect(ao).toHaveValue('0.05')
  await expect(shadows).toHaveValue('0.05')
  await expect(yaw).toHaveValue('-175')
  await expect(pitch).toHaveValue('90')
  await expect(light).toHaveValue('0.05')
  await expect(ambient).toHaveValue('1')
})

test('serves the icons that the page and the manifest declare', async ({ page, request }) => {
  await page.goto('/')
  const links = await page
    .locator('head link[rel="icon"], head link[rel="apple-touch-icon"]')
    .evaluateAll((els) => els.map((el) => ({ rel: el.getAttribute('rel'), href: el.getAttribute('href') })))
  expect(links.map((l) => l.rel)).toEqual(expect.arrayContaining(['icon', 'apple-touch-icon']))
  for (const { href } of links) {
    const res = await request.get(href!)
    expect(res.ok(), href!).toBe(true)
    expect(res.headers()['content-type'], href!).toMatch(/^image\//)
  }

  const manifest = await (await request.get('/manifest.json')).json()
  const icons: { src: string; sizes: string; type: string; purpose?: string }[] = manifest.icons
  // Android masks a maskable icon to its own shape, so it needs its own opaque PNG.
  expect(icons.some((i) => i.purpose === 'maskable' && i.type === 'image/png' && i.sizes === '512x512')).toBe(true)
  expect(icons.filter((i) => i.purpose !== 'maskable' && i.type === 'image/png').map((i) => i.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512']),
  )
  for (const icon of icons) {
    const res = await request.get(icon.src)
    expect(res.ok(), icon.src).toBe(true)
    if (icon.type !== 'image/png') continue
    const png = await res.body()
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.src).toBe(icon.sizes)
  }
})

test('clears the whole page under the default Custom CSS of an OBS browser source', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: 'Transparent (OBS)' }).check()
  const backgrounds = () =>
    page.evaluate(() => [document.documentElement, document.body].map((el) => getComputedStyle(el).backgroundColor))
  // In a normal browser tab, body's colour fills the page through the root.
  expect((await backgrounds())[1]).toBe('rgb(26, 26, 46)')

  await page.addStyleTag({ content: 'body { background-color: rgba(0, 0, 0, 0); margin: 0px auto; overflow: hidden; }' })
  expect(await backgrounds()).toEqual(['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'])
})
