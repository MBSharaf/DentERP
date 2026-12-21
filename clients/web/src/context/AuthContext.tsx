import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { setMonitoringUser } from '../lib/monitoring'
import {
  authedJson,
  loadStoredAuth,
  saveStoredAuth,
  setAuthExpiredHandler,
  setSubscriptionExpiredHandler,
  type StoredAuth,
} from '../api/client'
import { AuthContext, type AuthUser, type RegisterLabInput } from './useAuth'

const EXPIRED_NOTICE_KEY = 'denttag_sub_expired_notice'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [auth, setAuth] = useState<StoredAuth | null>(() => loadStoredAuth())
  const [expiredNotice, setExpiredNotice] = useState<string | null>(() => sessionStorage.getItem(EXPIRED_NOTICE_KEY))

  const monitoredUser = auth?.user
  useEffect(() => {
    setMonitoringUser(monitoredUser ? { id: monitoredUser.userId, tenantId: monitoredUser.tenantId, role: monitoredUser.role } : null)
  }, [monitoredUser])

  const clearExpiredNotice = useCallback(() => {
    sessionStorage.removeItem(EXPIRED_NOTICE_KEY)
    setExpiredNotice(null)
  }, [])

  const clearSession = useCallback(() => {
    saveStoredAuth(null)
    setAuth(null)
    queryClient.clear()
  }, [queryClient])

  const logout = useCallback(async () => {
    const current = loadStoredAuth()
    if (current?.refreshToken) {
      try {
        await authedJson('/api/v1/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        })
      } catch {
        // Always clear client session
      }
    }
    clearSession()
  }, [clearSession])

  const forceAutoExpireLogout = useCallback(
    async (customMessage?: string) => {
      const msg =
        customMessage ||
        'انتهى وقت الفترة التجريبية / الاشتراك الشهري وتم تسجيل الخروج تلقائياً! يرجى تسجيل الدخول كصاحب معمل أو مسئول لسداد الاشتراك أو طلب مهلة من الدعم الفني.'
      sessionStorage.setItem(EXPIRED_NOTICE_KEY, msg)
      setExpiredNotice(msg)
      await logout()
    },
    [logout],
  )

  useEffect(() => {
    setAuthExpiredHandler(clearSession)
    setSubscriptionExpiredHandler((detail) => {
      void forceAutoExpireLogout(detail)
    })
    return () => {
      setAuthExpiredHandler(null)
      setSubscriptionExpiredHandler(null)
    }
  }, [clearSession, forceAutoExpireLogout])

  const login = useCallback(
    async (email: string, password: string): Promise<StoredAuth> => {
      const res = await authedJson<StoredAuth>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password, deviceInfo: 'Denttag Web' }),
      })
      clearExpiredNotice()
      queryClient.clear()
      saveStoredAuth(res)
      setAuth(res)
      return res
    },
    [clearExpiredNotice, queryClient],
  )

  const registerLab = useCallback(
    async (input: RegisterLabInput): Promise<StoredAuth> => {
      const res = await authedJson<StoredAuth>('/api/v1/auth/register-lab', {
        method: 'POST',
        body: JSON.stringify(input),
      })
      clearExpiredNotice()
      queryClient.clear()
      saveStoredAuth(res)
      setAuth(res)
      return res
    },
    [clearExpiredNotice, queryClient],
  )

  const switchLab = useCallback(
    async (tenantId: string): Promise<StoredAuth> => {
      const current = loadStoredAuth()
      const res = await authedJson<StoredAuth>('/api/v1/auth/labs/switch', {
        method: 'POST',
        body: JSON.stringify({ tenantId, refreshToken: current?.refreshToken ?? null, deviceInfo: 'Denttag Web' }),
      })
      // Nothing cached from the previous lab may show in the next one.
      queryClient.clear()
      saveStoredAuth(res)
      setAuth(res)
      return res
    },
    [queryClient],
  )

  const refreshMe = useCallback(async () => {
    const current = loadStoredAuth()
    if (!current) return
    try {
      const me = await authedJson<AuthUser>('/api/v1/auth/me')
      const updated: StoredAuth = { ...current, user: me }
      saveStoredAuth(updated)
      setAuth(updated)
    } catch {
      // handled by authExpiredHandler if 401
    }
  }, [])

  // A new session token reloads the profile (roles, permissions, subscription) from the server.
  useEffect(() => {
    if (!auth?.accessToken) return
    let cancelled = false
    authedJson<AuthUser>('/api/v1/auth/me')
      .then((me) => {
        const current = loadStoredAuth()
        if (cancelled || !current) return
        const updated: StoredAuth = { ...current, user: me }
        saveStoredAuth(updated)
        setAuth(updated)
      })
      .catch(() => {
        // a 401 is handled by the auth-expired handler
      })
    return () => {
      cancelled = true
    }
  }, [auth?.accessToken])

  return (
    <AuthContext.Provider
      value={{
        auth,
        user: auth?.user ?? null,
        isAuthenticated: Boolean(auth?.accessToken && auth?.user),
        expiredNotice,
        clearExpiredNotice,
        forceAutoExpireLogout,
        login,
        registerLab,
        logout,
        refreshMe,
        switchLab,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
