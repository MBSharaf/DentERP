import { pickLang } from '../../api/enums'
import { SkeletonBlock } from '../../components/Skeleton'
import { ArrowLeft, ArrowRight, CheckCircle } from '../../components/icons'
import { ALL_PLAN_INCLUDES, PRICING_PLANS, tr3, type PlanCardItem } from '../../content/landingContent'
import type { Lang } from '../../i18n/translations'
import { cn } from '../../lib/cn'
import { navigatePublic } from '../../lib/publicRoutes'
import type { PlanPrice } from './api'
import { formatPrice } from './formatPrice'
import { usePlanPricing } from './usePlanPricing'

const SKELETON_CARDS = ['quarterly', 'semiannual', 'annual'] as const

/** The marketing copy (badge, bonus months, the old price) stays in the content file; the price comes from the API. */
const contentFor = (planCode: string): PlanCardItem | undefined =>
  PRICING_PLANS.find((p) => p.id === planCode.toLowerCase())

interface PricingPlanCardsProps {
  lang: Lang
}

/** Plan cards priced for the visitor's country, with loading, error, empty and loaded states. */
export function PricingPlanCards({ lang }: PricingPlanCardsProps) {
  const pricing = usePlanPricing()

  if (pricing.isPending) return <PricingSkeleton lang={lang} />
  if (pricing.isError) return <PricingError lang={lang} onRetry={() => void pricing.refetch()} isRetrying={pricing.isFetching} />
  if (pricing.data.plans.length === 0) return <PricingEmpty lang={lang} />

  return (
    <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {pricing.data.plans.map((plan) => (
        <PlanCard key={plan.planCode} plan={plan} content={contentFor(plan.planCode)} lang={lang} />
      ))}
    </div>
  )
}

function PlanCard({ plan, content, lang }: { plan: PlanPrice; content?: PlanCardItem; lang: Lang }) {
  const isHighlight = Boolean(content?.highlight)
  const ForwardArrow = lang === 'ar' ? ArrowLeft : ArrowRight
  const totalMonths = plan.paidMonths + plan.freeMonths
  // The struck-through list price is written in EGP, so it is shown only next to an EGP price.
  const showOldPrice = plan.currency === 'EGP' && content !== undefined && content.oldPrice > plan.amount

  return (
    <article
      className={cn(
        'relative flex flex-col justify-between rounded-[26px] p-6 sm:p-7',
        isHighlight ? 'bento-hero' : 'bento-card bento-card-interactive',
      )}
    >
      {content?.badge && (
        <span className="absolute -top-3.5 start-6 rounded-full bg-[#BF360C] px-3.5 py-1 text-[11px] font-extrabold text-white shadow-md">
          {tr3(content.badge, lang)}
        </span>
      )}

      <div>
        <h3 className={cn('font-display text-lg font-extrabold', isHighlight && 'text-white')}>
          {content ? tr3(content.name, lang) : pickLang(lang, plan.nameAr, plan.nameEn)}
        </h3>
        {content && (
          <p className={cn('mt-1 text-xs font-bold', isHighlight ? 'text-[#8CEAE0]' : 'text-[var(--brand-teal-ink)]')}>
            {tr3(content.bonus, lang)}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className={cn('font-num text-3xl font-extrabold sm:text-4xl', isHighlight && 'text-white')}>
            {formatPrice(plan.amount, plan.currency, lang)}
          </span>
          {showOldPrice && (
            <span className={cn('font-num text-sm line-through', isHighlight ? 'text-white/70' : 'text-[var(--ink-muted)]')}>
              {formatPrice(content.oldPrice, plan.currency, lang)}
            </span>
          )}
        </div>

        <p className={cn('mt-1 text-xs font-semibold', isHighlight ? 'text-white/70' : 'text-[var(--ink-muted)]')}>
          {pickLang(
            lang,
            `${formatPrice(Math.round(plan.amount / totalMonths), plan.currency, lang)} / شهر فعلياً (${totalMonths} شهر)`,
            `${formatPrice(Math.round(plan.amount / totalMonths), plan.currency, lang)} / effective month (${totalMonths} months)`,
            `${formatPrice(Math.round(plan.amount / totalMonths), plan.currency, lang)} / mois effectif (${totalMonths} mois)`,
          )}
        </p>

        <ul className={cn('mt-6 space-y-2.5 border-t pt-5 text-xs', isHighlight ? 'border-white/15' : 'border-[var(--border-hairline)]')}>
          {ALL_PLAN_INCLUDES.map((feat) => (
            <li key={feat.en} className={cn('flex items-start gap-2', isHighlight ? 'text-white/90' : 'text-[var(--ink-secondary)]')}>
              <CheckCircle size={16} className="mt-0.5 shrink-0 text-[#08C4B4]" />
              <span>{tr3(feat, lang)}</span>
            </li>
          ))}
        </ul>
      </div>

      <button
        type="button"
        onClick={() => navigatePublic('/signup')}
        className={cn(
          'mt-7 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold transition',
          isHighlight ? 'btn-coral' : 'btn-surface hover:border-teal',
        )}
      >
        <span>{pickLang(lang, 'سجّل وابدأ بالباقة دي', 'Register with this plan', 'S’inscrire avec cette offre')}</span>
        <ForwardArrow size={15} />
      </button>
    </article>
  )
}

function PricingSkeleton({ lang }: { lang: Lang }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={pickLang(lang, 'جاري تحميل الأسعار', 'Loading prices', 'Chargement des tarifs')}
      className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
    >
      {SKELETON_CARDS.map((id) => (
        <div key={id} className="bento-card space-y-4 rounded-[26px] p-6 sm:p-7">
          <SkeletonBlock className="h-5 w-32" />
          <SkeletonBlock className="h-3.5 w-44" />
          <SkeletonBlock className="h-10 w-40" />
          <SkeletonBlock className="h-3 w-36" />
          <div className="space-y-2.5 pt-3">
            <SkeletonBlock className="h-3 w-full" />
            <SkeletonBlock className="h-3 w-5/6" />
            <SkeletonBlock className="h-3 w-4/6" />
          </div>
          <SkeletonBlock className="h-12 w-full rounded-2xl" />
        </div>
      ))}
    </div>
  )
}

function PricingError({ lang, onRetry, isRetrying }: { lang: Lang; onRetry: () => void; isRetrying: boolean }) {
  return (
    <div role="alert" className="bento-card mx-auto mt-10 max-w-md space-y-3 rounded-[26px] p-6 text-center">
      <p className="text-sm font-bold">
        {pickLang(lang, 'ما قدرناش نحمّل الأسعار دلوقتي.', 'We could not load the prices right now.', 'Impossible de charger les tarifs pour le moment.')}
      </p>
      <p className="text-xs text-[var(--ink-muted)]">
        {pickLang(lang, 'اتأكد من الإنترنت وجرّب تاني.', 'Check your connection and try again.', 'Vérifiez votre connexion et réessayez.')}
      </p>
      <button
        type="button"
        onClick={onRetry}
        disabled={isRetrying}
        className="btn-coral inline-flex cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-sm font-bold disabled:cursor-wait disabled:opacity-60"
      >
        {isRetrying ? pickLang(lang, 'جاري المحاولة…', 'Retrying…', 'Nouvel essai…') : pickLang(lang, 'إعادة المحاولة', 'Retry', 'Réessayer')}
      </button>
    </div>
  )
}

function PricingEmpty({ lang }: { lang: Lang }) {
  return (
    <div className="bento-card mx-auto mt-10 max-w-md space-y-3 rounded-[26px] p-6 text-center">
      <p className="text-sm font-bold">
        {pickLang(lang, 'مفيش باقات متاحة لدولتك حالياً.', 'No plans are available in your country yet.', 'Aucune offre disponible dans votre pays pour le moment.')}
      </p>
      <button
        type="button"
        onClick={() => navigatePublic('/contact')}
        className="btn-surface inline-flex cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-sm font-bold"
      >
        {pickLang(lang, 'كلّمنا', 'Contact us', 'Nous contacter')}
      </button>
    </div>
  )
}
