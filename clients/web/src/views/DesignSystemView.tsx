import { BrandMark } from '../components/BrandMark'
import { translations, type Lang } from '../i18n/translations'

interface DesignSystemViewProps {
  lang: Lang
}

const CORE_SWATCHES = [
  { name: 'Alabaster Canvas', hex: '#F5F5F5', rgb: 'rgb(245, 245, 245)', roleAr: 'خلفية الوضع الفاتح + نص الوضع الداكن', roleEn: 'Light canvas & dark mode primary ink', textDark: true },
  { name: 'Clinical Teal', hex: '#76ABAE', rgb: 'rgb(118, 171, 174)', roleAr: 'اللون الأساسي للهوية والأسنان والرسوم البيانية', roleEn: 'Primary brand, selected teeth & analytics', textDark: true },
  { name: 'Deep Slate Charcoal', hex: '#303841', rgb: 'rgb(48, 56, 65)', roleAr: 'النص الأساسي وكروت الـ Hero وسطح الداكن', roleEn: 'Primary ink, Hero KPI card & dark surfaces', textDark: false },
  { name: 'Precision Coral', hex: '#FF5722', rgb: 'rgb(255, 87, 34)', roleAr: 'الأزرار الرئيسية (CTA) والحالات المستعجلة', roleEn: 'Primary CTAs, urgent & overdue accents', textDark: false },
]

export function DesignSystemView({ lang }: DesignSystemViewProps) {
  const t = translations[lang]

  return (
    <div className="space-y-5">
      {/* Brand Identity Card */}
      <div className="bento-card flex flex-wrap items-center justify-between gap-6 p-6">
        <div className="flex items-center gap-4">
          <BrandMark size={56} />
          <div>
            <h2 className="font-display text-2xl font-bold">
              Dent <span style={{ color: 'var(--brand-teal)' }}>ERP</span>
            </h2>
            <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>
              {t.dsSub}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-[#303841] px-5 py-3 text-[#F5F5F5]">
          <BrandMark size={34} />
          <div className="text-start">
            <p className="font-display text-base font-bold leading-none">
              Dent <span className="text-[#76ABAE]">ERP</span>
            </p>
            <p className="mt-1 text-[11px] text-white/65">{t.brandSubtitle}</p>
          </div>
        </div>
      </div>

      {/* 4-Color Palette Grid */}
      <div className="bento-card p-6">
        <h3 className="font-display mb-4 text-base font-bold">{t.dsPaletteTitle}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {CORE_SWATCHES.map((s) => (
            <div
              key={s.hex}
              className="overflow-hidden rounded-2xl border"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
            >
              <div
                className="flex h-28 items-end justify-between p-4"
                style={{ backgroundColor: s.hex, color: s.textDark ? '#303841' : '#FFFFFF' }}
              >
                <span className="font-display text-sm font-bold">{s.name}</span>
                <bdi dir="ltr" className="font-mono-num rounded-lg bg-black/10 px-2 py-0.5 text-xs font-semibold">
                  {s.hex}
                </bdi>
              </div>
              <div className="p-3.5">
                <bdi dir="ltr" className="font-mono-num block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {s.rgb}
                </bdi>
                <p className="mt-1 text-xs font-medium">{lang === 'ar' ? s.roleAr : s.roleEn}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Typography & Status Badges */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="bento-card space-y-3 p-6">
          <h3 className="font-display text-base font-bold">{t.dsTypographyTitle}</h3>
          <p className="font-display text-3xl font-bold">
            {lang === 'ar' ? 'معمل الأسنان الرقمي الحديث' : 'Precision Dental Lab ERP'}
          </p>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            {lang === 'ar'
              ? 'خط IBM Plex Sans Arabic لقراءة مريحة في الجداول المالية والفواتير، مع Alexandria للعناوين وIBM Plex Mono لأرقام الحالات والأسنان والمبالغ.'
              : 'Plus Jakarta Sans paired with IBM Plex Sans Arabic for crisp bilingual tables, and IBM Plex Mono with tabular numerals for case codes and EGP figures.'}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <bdi dir="ltr" className="font-mono-num rounded-xl px-3 py-1.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
              CASE-2026-00412
            </bdi>
            <bdi dir="ltr" className="font-mono-num rounded-xl px-3 py-1.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
              FDI: 11, 12, 21, 22
            </bdi>
            <bdi dir="ltr" className="font-mono-num rounded-xl px-3 py-1.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
              238,450.00 EGP
            </bdi>
          </div>
        </div>

        <div className="bento-card space-y-4 p-6">
          <h3 className="font-display text-base font-bold">{t.dsComponentsTitle}</h3>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" className="rounded-xl px-4 py-2 text-xs font-bold text-white" style={{ backgroundColor: 'var(--accent-coral)' }}>
              {lang === 'ar' ? 'إجراء رئيسي (Coral CTA)' : 'Primary CTA'}
            </button>
            <button type="button" className="rounded-xl px-4 py-2 text-xs font-bold text-white" style={{ backgroundColor: 'var(--brand-teal-solid)' }}>
              {lang === 'ar' ? 'إجراء ثانوي (Teal)' : 'Clinical Teal'}
            </button>
            <button type="button" className="rounded-xl px-4 py-2 text-xs font-bold" style={{ backgroundColor: 'var(--nav-active-bg)', color: 'var(--nav-active-fg)' }}>
              {lang === 'ar' ? 'إصدار فاتورة PDF' : 'Issue PDF Invoice'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--ink-secondary)' }}>
              {lang === 'ar' ? 'تم الاستلام · Received' : 'Received'}
            </span>
            <span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
              {lang === 'ar' ? 'قيد التصنيع · In Production' : 'In Production'}
            </span>
            <span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
              {lang === 'ar' ? 'جاهز / ETA Valid' : 'Ready / ETA Valid'}
            </span>
            <span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
              {lang === 'ar' ? 'دفع جزئي · Partial' : 'Partially Paid'}
            </span>
            <span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
              {lang === 'ar' ? 'مستعجل / متأخر · Urgent' : 'Urgent / Overdue'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
