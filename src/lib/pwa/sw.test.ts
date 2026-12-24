import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ORIGIN = 'http://localhost:3000'
const SW_SOURCE = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8')

type FakeRequest = { url: string; method: string; mode: string }
type FetchEvent = { request: FakeRequest; respondWith: (r: Promise<Response>) => void }
type ActivateEvent = { waitUntil: (work: Promise<unknown>) => void }

// Runs public/sw.js against fakes of the service worker globals that it reads.
function loadServiceWorker(network: () => Promise<Response>) {
  let onFetch: ((event: FetchEvent) => void) | undefined
  let onActivate: ((event: ActivateEvent) => void) | undefined
  const cache = {
    addAll: vi.fn(async () => {}),
    put: vi.fn(async () => {}),
    match: vi.fn(async (): Promise<Response | undefined> => undefined),
    keys: vi.fn(async (): Promise<{ url: string }[]> => []),
    delete: vi.fn(async (_request: { url: string }) => true),
  }
  const caches = {
    open: vi.fn(async () => cache),
    match: vi.fn(async (): Promise<Response | undefined> => undefined),
    keys: vi.fn(async (): Promise<string[]> => []),
    delete: vi.fn(async (_key: string) => true),
  }
  const self = {
    location: { origin: ORIGIN },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
    addEventListener: (
      ...[type, listener]:
        | ['fetch', (event: FetchEvent) => void]
        | ['activate', (event: ActivateEvent) => void]
    ) => {
      if (type === 'fetch') onFetch = listener
      if (type === 'activate') onActivate = listener
    },
  }
  new Function('self', 'caches', 'fetch', SW_SOURCE)(self, caches, network)

  async function dispatchFetch(request: FakeRequest): Promise<Response> {
    let response: Promise<Response> | undefined
    onFetch!({ request, respondWith: (r) => { response = r } })
    const result = await response!
    // The worker writes to the cache without awaiting it.
    await new Promise((resolve) => setTimeout(resolve, 0))
    return result
  }

  async function dispatchActivate() {
    let work: Promise<unknown> | undefined
    onActivate!({ waitUntil: (promise) => { work = promise } })
    await work
  }

  return { cache, caches, dispatchActivate, dispatchFetch }
}

const asset = (path: string): FakeRequest => ({ url: ORIGIN + path, method: 'GET', mode: 'cors' })
const navigation = (path: string): FakeRequest => ({ url: ORIGIN + path, method: 'GET', mode: 'navigate' })

describe('service worker', () => {
  it('deletes only retired Animovi caches on activation', async () => {
    const { caches, dispatchActivate } = loadServiceWorker(async () => new Response())
    caches.keys.mockResolvedValue([
      'vrm-tuber-v1',
      'animovi-v1',
      'animovi-v2',
      'animovi-v3',
      'other-app-v1',
      'animovi-preview-v1',
    ])

    await dispatchActivate()

    expect(caches.delete.mock.calls.map(([key]) => key).sort()).toEqual([
      'animovi-v1',
      'animovi-v2',
      'vrm-tuber-v1',
    ])
  })

  it('caches a full same-origin response', async () => {
    const { cache, dispatchFetch } = loadServiceWorker(async () => new Response('js'))
    const request = asset('/_next/static/chunks/a.js')

    await dispatchFetch(request)

    expect(cache.put).toHaveBeenCalledWith(request, expect.any(Response))
  })

  it('does not cache a 206 partial response, which Cache.put() rejects', async () => {
    const { cache, dispatchFetch } = loadServiceWorker(
      async () => new Response('part', { status: 206 }),
    )

    const response = await dispatchFetch(asset('/__perf_footage.mp4'))

    expect(response.status).toBe(206)
    expect(cache.put).not.toHaveBeenCalled()
  })

  it('stores each online navigation as the offline shell', async () => {
    const { cache, dispatchFetch } = loadServiceWorker(async () => new Response('<html>v2</html>'))

    await dispatchFetch(navigation('/?footage=1'))

    expect(cache.put).toHaveBeenCalledWith('/', expect.any(Response))
  })

  it('drops the files that only the old build used before it answers with a new page', async () => {
    const page = (etag: string) => new Response('<script src="/_next/shared.js">', { headers: { etag } })
    const { cache, dispatchFetch } = loadServiceWorker(async () => page('"new"'))
    const [shared, old] = [asset('/_next/shared.js'), asset('/_next/old.js')]
    cache.keys.mockResolvedValue([shared, old])

    cache.match.mockResolvedValue(page('"new"'))
    await dispatchFetch(navigation('/'))
    expect(cache.delete).not.toHaveBeenCalled()

    cache.match.mockResolvedValue(page('"old"'))
    const response = await dispatchFetch(navigation('/'))
    expect(cache.delete).toHaveBeenCalledExactlyOnceWith(old)
    expect(await response.text()).toContain('shared.js')
  })

  it('serves the cached shell for an offline navigation', async () => {
    const { caches, dispatchFetch } = loadServiceWorker(async () => {
      throw new TypeError('Failed to fetch')
    })
    const shell = new Response('<html>shell</html>')
    caches.match.mockResolvedValue(shell)

    expect(await dispatchFetch(navigation('/'))).toBe(shell)
    expect(caches.match).toHaveBeenCalledWith('/', { cacheName: 'animovi-v3' })
  })

  it('looks for an offline asset only in the current Animovi cache', async () => {
    const { caches, dispatchFetch } = loadServiceWorker(async () => { throw new TypeError('offline') })
    const request = asset('/_next/chunk.js')
    const chunk = new Response('js')
    caches.match.mockResolvedValue(chunk)

    expect(await dispatchFetch(request)).toBe(chunk)
    expect(caches.match).toHaveBeenCalledWith(request, { cacheName: 'animovi-v3' })
  })
})
