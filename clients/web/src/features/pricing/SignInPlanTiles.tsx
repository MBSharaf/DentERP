import { pickLang } from '../../api/enums'
import { SkeletonBlock } from '../../components/Skeleton'
import { PRICING_PLANS } from '../../content/landingContent'
import type { Lang } from '../../i18n/translations'
import { cn } from '../../lib/cn'
import type { PlanPrice } from './api'
import { formatPrice } from './formatPrice'
import { usePlanPricing } from './usePlanPricing'

const SKELETON_TILES = ['quarterly', 'semiannual', 'annual'] as const

interface SignInPlanTilesProps {
  lang: Lang
}

/** The compact plan strip beside the sign-in form, priced by the server for the visitor's country. */
export function SignInPlanTiles({ lang }: SignInPlanTilesProps) {
  const pricing = usePlanPricing()
  const tr = (ar: string, en: string, fr?: string) => pickLang(lang, ar, en, fr)

  if (pricing.isPending) {
    return (
      <div role="status" aria-busy="true" aria-label={tr('جاري تحميل الأسعار', 'Loading prices', 'Chargement des tarifs')} className="grid grid-cols-3 gap-2">
        {SKELETON_TILES.map((id) => (
          <SkeletonBlock key={id} className="h-28 rounded-2xl opacity-30" />
        ))}
      </div>
    )
  }

  if (pricing.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 p-3 text-xs text-white/80">
        <span>{tr('ما قدرناش نحمّل الأسعار دلوقتي.', 'We could not load the prices right now.', 'Impossible de charger les tarifs pour le moment.')}</span>
        <button
          type="button"
          onClick={() => void pricing.refetch()}
          disabled={pricing.isFetching}
          className="cursor-pointer rounded-xl border border-white/30 px-3 py-1 font-bold text-white disabled:cursor-wait disabled:opacity-60"
        >
          {tr('إعادة المحاولة', 'Retry', 'Réessayer')}
        </button>
      </div>
    )
  }

  const plans = pricing.data.plans
  if (plans.length === 0) {
    return (
      <p className="rounded-2xl border border-white/15 p-3 text-xs text-white/80">
        {tr('مفيش باقات متاحة لدولتك حالياً.', 'No plans are available in your country yet.', 'Aucune offre disponible dans votre pays pour le moment.')}
      </p>
    )
  }

  // The 25% offer and the struck-through list prices are written in EGP.
  const isEgpOnly = plans.every((p) => p.currency === 'EGP')

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-white">{tr('الباقات', 'Plans', 'Offres')}</p>
        {isEgpOnly && (
          <span className="rounded-full bg-[#BF360C] px-2.5 py-1 text-[11px] font-bold text-white">
            {tr('خصم 25% على كل الباقات', '25% off every plan', '-25 % sur toutes les offres')}
          </span>
        )}
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {plans.map((plan) => (
          <PlanTile key={plan.planCode} plan={plan} lang={lang} />
        ))}
      </ul>
    </div>
  )
}

function PlanTile({ plan, lang }: { plan: PlanPrice; lang: Lang }) {
  const tr = (ar: string, en: string, fr?: string) => pickLang(lang, ar, en, fr)
  const content = PRICING_PLANS.find((p) => p.id === plan.planCode.toLowerCase())
  const isHighlight = Boolean(content?.highlight)
  const showOldPrice = plan.currency === 'EGP' && content !== undefined && content.oldPrice > plan.amount

  return (
    <li
      className={cn(
        'relative flex min-w-0 flex-col rounded-2xl border px-1.5 py-2.5 text-center sm:p-3',
        isHighlight ? 'border-[#FF8A65] bg-[rgba(255,87,34,0.14)]' : 'border-white/15 bg-white/5',
      )}
    >
      {isHighlight && (
        <span className="absolute -top-2.5 start-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#BF360C] px-2 py-0.5 text-[11px] font-bold text-white rtl:translate-x-1/2">
          {tr('الأوفر', 'Best value', 'Meilleur choix')}
        </span>
      )}
      <p className="text-sm font-bold text-white">{monthsLabel(plan.paidMonths, lang)}</p>
      {plan.freeMonths > 0 && <p className="text-[11px] font-semibold text-[#9FD0D3]">{freeMonthsLabel(plan.freeMonths, lang)}</p>}
      {showOldPrice && <p className="font-num mt-2 text-[11px] text-white/70 line-through">{formatPrice(content.oldPrice, plan.currency, lang)}</p>}
      <p className={cn('font-num text-[13px] font-bold leading-tight text-white sm:text-base', !showOldPrice && 'mt-2')}>
        {formatPrice(plan.amount, plan.currency, lang)}
      </p>
    </li>
  )
}

const MONTHS_IN_YEAR = 12

// Arabic has its own words for one and two months; the index is the number of months.
const ARABIC_FREE_MONTHS: readonly (string | undefined)[] = [undefined, '+ شهر مجاناً', '+ شهرين مجاناً']

function monthsLabel(months: number, lang: Lang): string {
  if (months === MONTHS_IN_YEAR) return pickLang(lang, 'سنة', '12 months', '12 mois')
  return pickLang(lang, `${months} شهور`, `${months} months`, `${months} mois`)
}

function freeMonthsLabel(months: number, lang: Lang): string {
  if (lang === 'ar') return ARABIC_FREE_MONTHS[months] ?? `+ ${months} شهور مجاناً`
  if (lang === 'fr') return months === 1 ? '+ 1 mois offert' : `+ ${months} mois offerts`
  return months === 1 ? '+ 1 month free' : `+ ${months} months free`
}
