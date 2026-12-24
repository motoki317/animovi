import { it, expect, vi, afterEach } from 'vitest'
import { missingBrowserFeatures } from './browser-support'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const mediaDevices = { getUserMedia: vi.fn() }

// No case has a service worker, which is optional.
it.each([
  { context: {}, mediaDevices, missing: [] },
  { context: null, mediaDevices, missing: ['WebGL2'] },
  { context: {}, mediaDevices: undefined, missing: ['Camera API'] },
])('reports $missing as missing', ({ context, mediaDevices, missing }) => {
  vi.stubGlobal('navigator', { mediaDevices })
  vi.spyOn(document, 'createElement').mockReturnValue({ getContext: () => context } as unknown as HTMLElement)

  expect(missingBrowserFeatures()).toEqual(missing)
})
