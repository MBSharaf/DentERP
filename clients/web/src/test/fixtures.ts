import type { StoredAuth } from '../api/client'

export function makeStoredAuth(patch: Partial<StoredAuth['user']> = {}, accessToken = 'access-1'): StoredAuth {
  return {
    accessToken,
    refreshToken: `refresh-for-${accessToken}`,
    accessTokenExpiresAtUtc: '2030-01-01T00:00:00Z',
    user: {
      userId: 'u-1',
      tenantId: 't-1',
      fullName: 'Test Owner',
      email: 'owner@test.local',
      phone: '01000000000',
      role: 'LabOwner',
      canViewPrices: true,
      hasFinancePin: false,
      preferredLang: 'ar',
      preferredTheme: 'light',
      ...patch,
    },
  }
}
