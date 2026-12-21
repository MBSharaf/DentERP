import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'

export type PeriodMode = 'all' | 'week' | 'month' | 'specific-month' | 'custom-days'

export interface PeriodFilterValue {
  mode: PeriodMode
  /** YYYY-MM when mode === 'specific-month' */
  specificMonth: string
  /** Number of trailing days when mode === 'custom-days' and customRangeActive === false */
  daysCount: number
  /** Explicit YYYY-MM-DD start/end when user edits exact dates */
  fromDate: string
  toDate: string
  useExactRange: boolean
}

export interface PeriodBounds {
  fromIso?: string
  toIso?: string
  label: string
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function todayYmd(): string {
  const now = new Date()
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

export function shiftDaysYmd(daysBack: number): string {
  const d = new Date()
  d.setDate(d.getDate() - Math.max(0, daysBack))
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function createDefaultPeriodFilter(): PeriodFilterValue {
  const now = new Date()
  return {
    mode: 'all',
    specificMonth: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`,
    daysCount: 7,
    fromDate: shiftDaysYmd(6),
    toDate: todayYmd(),
    useExactRange: false,
  }
}

export function resolvePeriodBounds(value: PeriodFilterValue, lang: Lang): PeriodBounds {
  const now = new Date()
  if (value.mode === 'all') {
    return { label: pickLang(lang, 'كل الفترات', 'All Time', 'Toutes périodes') }
  }

  if (value.mode === 'week') {
    const start = shiftDaysYmd(6)
    const end = todayYmd()
    return {
      fromIso: `${start}T00:00:00Z`,
      toIso: `${end}T23:59:59Z`,
      label: pickLang(lang, `آخر أسبوع (${start} → ${end})`, `Last 7 Days (${start} → ${end})`),
    }
  }

  if (value.mode === 'month') {
    const y = now.getFullYear()
    const m = now.getMonth() + 1
    const lastDay = new Date(y, m, 0).getDate()
    const start = `${y}-${pad2(m)}-01`
    const end = `${y}-${pad2(m)}-${pad2(lastDay)}`
    return {
      fromIso: `${start}T00:00:00Z`,
      toIso: `${end}T23:59:59Z`,
      label: pickLang(lang, `هذا الشهر (${y}-${pad2(m)})`, `This Month (${y}-${pad2(m)})`),
    }
  }

  if (value.mode === 'specific-month') {
    const parts = (value.specificMonth || '').split('-')
    const y = Number(parts[0]) || now.getFullYear()
    const m = Number(parts[1]) || now.getMonth() + 1
    const lastDay = new Date(y, m, 0).getDate()
    const start = `${y}-${pad2(m)}-01`
    const end = `${y}-${pad2(m)}-${pad2(lastDay)}`
    return {
      fromIso: `${start}T00:00:00Z`,
      toIso: `${end}T23:59:59Z`,
      label: pickLang(lang, `شهر ${y}-${pad2(m)}`, `Month ${y}-${pad2(m)}`),
    }
  }

  // custom-days
  if (value.useExactRange && value.fromDate && value.toDate) {
    const start = value.fromDate <= value.toDate ? value.fromDate : value.toDate
    const end = value.fromDate <= value.toDate ? value.toDate : value.fromDate
    return {
      fromIso: `${start}T00:00:00Z`,
      toIso: `${end}T23:59:59Z`,
      label: `${start} → ${end}`,
    }
  }

  const days = Math.max(1, Math.min(3650, Math.floor(Number(value.daysCount) || 7)))
  const start = shiftDaysYmd(days - 1)
  const end = todayYmd()
  return {
    fromIso: `${start}T00:00:00Z`,
    toIso: `${end}T23:59:59Z`,
    label: pickLang(lang, `آخر ${days} يوم (${start} → ${end})`, `Last ${days} days (${start} → ${end})`),
  }
}
