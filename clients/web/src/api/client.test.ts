import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse } from '../test/render'
import { makeStoredAuth } from '../test/fixtures'
import {
  authedFetch,
  authedJson,
  extractApiError,
  loadStoredAuth,
  saveStoredAuth,
  setAuthExpiredHandler,
  setSubscriptionExpiredHandler,
} from './client'

const urlOf = (input: RequestInfo | URL) => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
const bearerOf = (init?: RequestInit) => new Headers(init?.headers).get('Authorization')

afterEach(() => {
  setAuthExpiredHandler(null)
  setSubscriptionExpiredHandler(null)
})

describe('stored session', () => {
  it('reads back a saved session and clears it', () => {
    saveStoredAuth(makeStoredAuth())
    expect(loadStoredAuth()?.user.email).toBe('owner@test.local')
    saveStoredAuth(null)
    expect(loadStoredAuth()).toBeNull()
  })

  it('treats a corrupted value as signed out', () => {
    window.localStorage.setItem('denttag_auth_v1', '{not json')
    expect(loadStoredAuth()).toBeNull()
  })
})

describe('authedJson', () => {
  it('sends the access token and returns the JSON body', async () => {
    saveStoredAuth(makeStoredAuth())
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ ok: 1 }))
    await expect(authedJson('/api/v1/cases')).resolves.toEqual({ ok: 1 })
    expect(bearerOf(fetchMock.mock.calls[0][1])).toBe('Bearer access-1')
  })

  it('throws the server message on a failed request', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ detail: 'Case is locked' }, 409))
    await expect(authedJson('/api/v1/cases/1', { method: 'PUT', body: '{}' })).rejects.toThrow('Case is locked')
  })

  it('renews an expired token once and repeats the request', async () => {
    saveStoredAuth(makeStoredAuth())
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = urlOf(input)
      if (url.endsWith('/api/v1/auth/refresh')) return jsonResponse(makeStoredAuth({}, 'access-2'))
      return bearerOf(init) === 'Bearer access-2' ? jsonResponse({ items: [] }) : jsonResponse({}, 401)
    })

    await expect(authedJson('/api/v1/doctors')).resolves.toEqual({ items: [] })
    expect(loadStoredAuth()?.accessToken).toBe('access-2')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('signs the user out when the session cannot be renewed', async () => {
    saveStoredAuth(makeStoredAuth())
    const onExpired = vi.fn()
    setAuthExpiredHandler(onExpired)
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      urlOf(input).endsWith('/api/v1/auth/refresh') ? jsonResponse({}, 401) : jsonResponse({}, 401),
    )

    await expect(authedJson('/api/v1/doctors')).rejects.toThrow()
    expect(onExpired).toHaveBeenCalledOnce()
    expect(loadStoredAuth()).toBeNull()
  })

  it('reports an expired subscription with the server detail', async () => {
    saveStoredAuth(makeStoredAuth())
    const onSubscriptionExpired = vi.fn()
    setSubscriptionExpiredHandler(onSubscriptionExpired)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ detail: 'Plan expired' }, 402))

    await expect(authedJson('/api/v1/cases')).rejects.toThrow()
    expect(onSubscriptionExpired).toHaveBeenCalledWith('Plan expired')
  })

  it('does not treat the subscription page itself as expired', async () => {
    const onSubscriptionExpired = vi.fn()
    setSubscriptionExpiredHandler(onSubscriptionExpired)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({}, 402))
    await expect(authedJson('/api/v1/lab/subscription')).rejects.toThrow()
    expect(onSubscriptionExpired).not.toHaveBeenCalled()
  })
})

describe('authedFetch', () => {
  it('shares one network call between identical GETs in flight', async () => {
    let release: (r: Response) => void = () => {}
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise<Response>((r) => (release = r)))
    const first = authedFetch('/api/v1/dashboard')
    const second = authedFetch('/api/v1/dashboard')
    release(jsonResponse({ n: 1 }))
    const [a, b] = await Promise.all([first, second])
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(await a.json()).toEqual({ n: 1 })
    expect(await b.json()).toEqual({ n: 1 })
  })
})

describe('extractApiError', () => {
  it('translates known rule codes into the page language', () => {
    document.documentElement.lang = 'en'
    expect(extractApiError({ code: 'period_locked', detail: 'raw' })).toMatch(/period is locked/)
  })

  it('prefers detail, then title, then the fallback', () => {
    expect(extractApiError({ detail: 'D', title: 'T' })).toBe('D')
    expect(extractApiError({ title: 'T' })).toBe('T')
    expect(extractApiError(null, 'fallback')).toBe('fallback')
  })
})
