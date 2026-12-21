import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { loadStoredAuth, saveStoredAuth } from '../api/client'
import { makeStoredAuth } from '../test/fixtures'
import { mockApi } from '../test/mockApi'
import { createTestQueryClient } from '../test/render'
import { AuthProvider } from './AuthContext'
import { useAuth } from './useAuth'

function renderAuth() {
  const queryClient = createTestQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  )
  return { queryClient, ...renderHook(() => useAuth(), { wrapper }) }
}

describe('AuthProvider', () => {
  it('starts signed out with nothing stored', () => {
    mockApi({})
    const { result } = renderAuth()
    expect(result.current.isAuthenticated).toBe(false)
  })

  it('signs in, keeps the session, and drops data cached for anyone before', async () => {
    const session = makeStoredAuth()
    const api = mockApi({ 'POST /api/v1/auth/login': session, 'GET /api/v1/auth/me': session.user })
    const { result, queryClient } = renderAuth()
    queryClient.setQueryData(['cases'], ['someone else'])

    await act(() => result.current.login('  owner@test.local ', 'pw'))

    expect(result.current.isAuthenticated).toBe(true)
    expect(loadStoredAuth()?.accessToken).toBe('access-1')
    expect(queryClient.getQueryData(['cases'])).toBeUndefined()
    expect(api.callsTo('POST', '/api/v1/auth/login')[0].body).toMatchObject({ email: 'owner@test.local', password: 'pw' })
  })

  it('refreshes the profile from the server for a stored session', async () => {
    saveStoredAuth(makeStoredAuth({ fullName: 'Old name' }))
    mockApi({ 'GET /api/v1/auth/me': makeStoredAuth({ fullName: 'New name' }).user })
    const { result } = renderAuth()
    await waitFor(() => expect(result.current.user?.fullName).toBe('New name'))
  })

  it('signs out even when the server cannot be reached', async () => {
    saveStoredAuth(makeStoredAuth())
    mockApi({ 'GET /api/v1/auth/me': makeStoredAuth().user })
    const { result } = renderAuth()

    await act(() => result.current.logout())

    expect(result.current.isAuthenticated).toBe(false)
    expect(loadStoredAuth()).toBeNull()
  })

  it('signs the lab out with a notice when the subscription has ended', async () => {
    saveStoredAuth(makeStoredAuth())
    mockApi({ 'GET /api/v1/auth/me': makeStoredAuth().user, 'POST /api/v1/auth/logout': {} })
    const { result } = renderAuth()

    await act(() => result.current.forceAutoExpireLogout('Plan ended'))

    expect(result.current.isAuthenticated).toBe(false)
    expect(result.current.expiredNotice).toBe('Plan ended')
  })
})
