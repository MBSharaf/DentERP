import type { Lang } from '../../i18n/translations'

// Arabic keeps Western digits, as everywhere else on the site.
const LOCALES: Record<Lang, string> = { ar: 'ar-EG-u-nu-latn', en: 'en-US', fr: 'fr-FR' }

/**
 * A price in its own currency, written the way the reader's language writes money
 * (e.g. "18,750 ج.م." in Arabic, "SAR 2,250" in English). Whole amounts show no decimals.
 */
export function formatPrice(amount: number, currency: string, lang: Lang): string {
  const isWhole = Number.isInteger(amount)
  return new Intl.NumberFormat(LOCALES[lang], {
    style: 'currency',
    currency,
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(amount)
}
