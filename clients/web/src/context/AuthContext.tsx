import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  authedJson,
  loadStoredAuth,
  saveStoredAuth,
  setAuthExpiredHandler,
  type StoredAuth,
} from '../api/client'

export type AuthUser = StoredAuth['user']

export interface RegisterLabInput {
  labNameAr: string
  labNameEn: string
  governorate: string
  city: string
  phonePrimary: string
  ownerFullName: string
  ownerEmail: string
  password: string
}

interface AuthContextValue {
  auth: StoredAuth | null
  user: AuthUser | null
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<StoredAuth>
  registerLab: (input: RegisterLabInput) => Promise<StoredAuth>
  logout: () => Promise<void>
  refreshMe: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [auth, setAuth] = useState<StoredAuth | null>(() => loadStoredAuth())

  const clearSession = useCallback(() => {
    saveStoredAuth(null)
    setAuth(null)
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    setAuthExpiredHandler(clearSession)
    return () => setAuthExpiredHandler(null)
  }, [clearSession])

  const login = useCallback(
    async (email: string, password: string): Promise<StoredAuth> => {
      const res = await authedJson<StoredAuth>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password, deviceInfo: 'DentERP Web' }),
      })
      queryClient.clear()
      saveStoredAuth(res)
      setAuth(res)
      return res
    },
    [queryClient],
  )

  const registerLab = useCallback(
    async (input: RegisterLabInput): Promise<StoredAuth> => {
      const res = await authedJson<StoredAuth>('/api/v1/auth/register-lab', {
        method: 'POST',
        body: JSON.stringify(input),
      })
      queryClient.clear()
      saveStoredAuth(res)
      setAuth(res)
      return res
    },
    [queryClient],
  )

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

  useEffect(() => {
    if (auth?.accessToken) {
      void refreshMe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.accessToken])

  return (
    <AuthContext.Provider
      value={{
        auth,
        user: auth?.user ?? null,
        isAuthenticated: Boolean(auth?.accessToken && auth?.user),
        login,
        registerLab,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
