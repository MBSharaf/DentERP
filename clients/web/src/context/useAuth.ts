import { createContext, useContext } from 'react'
import type { StoredAuth } from '../api/client'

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
  acceptTerms: boolean
}

export interface AuthContextValue {
  auth: StoredAuth | null
  user: AuthUser | null
  isAuthenticated: boolean
  expiredNotice: string | null
  clearExpiredNotice: () => void
  forceAutoExpireLogout: (customMessage?: string) => Promise<void>
  login: (email: string, password: string) => Promise<StoredAuth>
  registerLab: (input: RegisterLabInput) => Promise<StoredAuth>
  logout: () => Promise<void>
  refreshMe: () => Promise<void>
  /** Moves an owner's session to another lab they own. */
  switchLab: (tenantId: string) => Promise<StoredAuth>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

/** The signed-in session and the actions on it; only inside <AuthProvider>. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
