import { Lightning } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import type { Lang } from '../i18n/translations'

const MS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = 3600
const SECONDS_PER_DAY = 86400
const TWO_DIGITS = 2

interface Remaining {
  days: number
  hours: number
  minutes: number
  seconds: number
}

function remainingUntil(endsAtUtc: string): Remaining | null {
  const total = Math.floor((new Date(endsAtUtc).getTime() - Date.now()) / MS_PER_SECOND)
  if (Number.isNaN(total) || total <= 0) return null
  return {
    days: Math.floor(total / SECONDS_PER_DAY),
    hours: Math.floor((total % SECONDS_PER_DAY) / SECONDS_PER_HOUR),
    minutes: Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE),
    seconds: total % SECONDS_PER_MINUTE,
  }
}

const pad = (n: number) => String(n).padStart(TWO_DIGITS, '0')

const UNITS: { key: keyof Remaining; ar: string; en: string }[] = [
  { key: 'days', ar: 'يوم', en: 'days' },
  { key: 'hours', ar: 'ساعة', en: 'hrs' },
  { key: 'minutes', ar: 'دقيقة', en: 'min' },
  { key: 'seconds', ar: 'ثانية', en: 'sec' },
]

/** Live countdown to the end of the Dent ERP flash sale; renders nothing once it is over. */
export function FlashSaleCountdown({ endsAtUtc, discountPercent, lang }: { endsAtUtc: string; discountPercent: number; lang: Lang }) {
  const [left, setLeft] = useState(() => remainingUntil(endsAtUtc))

  useEffect(() => {
    const id = setInterval(() => setLeft(remainingUntil(endsAtUtc)), MS_PER_SECOND)
    return () => clearInterval(id)
  }, [endsAtUtc])

  if (!left) return null
  const ar = lang === 'ar'
  // The deadline is midnight; show the last day the offer is valid.
  const lastDay = new Date(new Date(endsAtUtc).getTime() - MS_PER_SECOND)
  const endDate = lastDay.toLocaleDateString(ar ? 'ar-EG' : 'en-GB', { dateStyle: 'long', timeZone: 'Africa/Cairo' })

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white"
      style={{ background: 'linear-gradient(135deg, var(--accent-coral) 0%, #C2410C 100%)' }}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 font-display text-sm font-black">
          <Lightning weight="fill" size={18} />
          {ar ? `فلاش سيل: خصم ${discountPercent}% + شهور مجانية` : `Flash sale: ${discountPercent}% off + free months`}
        </div>
        <p className="mt-0.5 text-[11px] opacity-90">
          {ar ? `العرض لآخر يوم ${endDate}. اشترك دلوقتي واحجز السعر.` : `Offer valid until ${endDate}. Subscribe now to lock the price.`}
        </p>
      </div>
      <div dir="ltr" className="flex gap-1.5">
        {UNITS.map((u) => (
          <div key={u.key} className="min-w-[48px] rounded-xl bg-white/20 px-2 py-1 text-center">
            <div className="font-num text-lg font-black leading-tight">{pad(left[u.key])}</div>
            <div className="text-[9px] font-bold opacity-90">{ar ? u.ar : u.en}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
