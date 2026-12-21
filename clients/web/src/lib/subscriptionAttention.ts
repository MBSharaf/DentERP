import type { TenantSubscription } from '../api/client'

export function canRoleViewSubscription(role?: string | null): boolean {
  return role === 'LabOwner' || role === 'LabManager'
}

/** Days before expiry when the strip comes back on every screen. */
const ATTENTION_DAYS = 7

/**
 * True when the plan needs action soon (expired, in grace, or in its last week). Otherwise the strip
 * stays off the working screens and lives only on the lab profile page.
 */
export function subscriptionNeedsAttention(subscription: TenantSubscription): boolean {
  return (
    subscription.isExpired ||
    subscription.isInGracePeriod ||
    subscription.showExpiryWarning ||
    subscription.daysRemaining <= ATTENTION_DAYS
  )
}
