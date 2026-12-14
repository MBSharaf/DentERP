import type { CSSProperties } from 'react'
import type { CheckoutStatusName } from '../api/client'
import type { Lang } from '../i18n/translations'

/** Badge colours for a reported InstaPay / wallet payment. */
export const CHECKOUT_STATUS_STYLE: Record<CheckoutStatusName, CSSProperties> = {
  Paid: { backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' },
  Failed: { backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' },
  Pending: { backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' },
}

export const CHECKOUT_STATUS_LABEL: Record<CheckoutStatusName, Record<Lang, string>> = {
  Paid: { ar: 'اتأكد واتفعّل', en: 'Confirmed', fr: 'Confirmé' },
  Failed: { ar: 'مرفوض', en: 'Rejected', fr: 'Refusé' },
  Pending: { ar: 'تحت المراجعة', en: 'Under review', fr: 'En vérification' },
}

/** React Query key for the lab's own reported transfers. */
export const MY_PAYMENTS_KEY = ['lab-subscription-payments'] as const
