import type { CSSProperties } from 'react'
import type { CheckoutStatusName } from '../api/client'
import type { Lang } from '../i18n/translations'

/** Badge colours for a Paymob payment attempt. */
export const CHECKOUT_STATUS_STYLE: Record<CheckoutStatusName, CSSProperties> = {
  Paid: { backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' },
  Failed: { backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' },
  Pending: { backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' },
}

export const CHECKOUT_STATUS_LABEL: Record<CheckoutStatusName, Record<Lang, string>> = {
  Paid: { ar: 'مدفوع ومفعّل', en: 'Paid', fr: 'Payé' },
  Failed: { ar: 'فشل الدفع', en: 'Failed', fr: 'Échoué' },
  Pending: { ar: 'لم يكتمل بعد', en: 'Not completed', fr: 'En attente' },
}
