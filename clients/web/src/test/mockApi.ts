import { vi } from 'vitest'
import { jsonResponse } from './render'

type Handler = unknown | ((request: { url: URL; init?: RequestInit; body: unknown }) => unknown)

/**
 * Answers fetch calls by "METHOD /path" (query string ignored). Unlisted calls fail with 404,
 * so a screen that calls an unexpected endpoint shows up in the test.
 */
export function mockApi(routes: Record<string, Handler>) {
  const calls: { method: string; path: string; body: unknown }[] = []
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const url = new URL(raw, 'http://localhost')
    const method = (init?.method ?? 'GET').toUpperCase()
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body
    calls.push({ method, path: url.pathname, body })
    const key = `${method} ${url.pathname}`
    if (!(key in routes)) return jsonResponse({ title: `No mock for ${key}` }, 404)
    const handler = routes[key]
    const result = typeof handler === 'function' ? (handler as (r: { url: URL; init?: RequestInit; body: unknown }) => unknown)({ url, init, body }) : handler
    return result instanceof Response ? result : jsonResponse(result)
  })
  return { fetchMock, calls, callsTo: (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path) }
}
