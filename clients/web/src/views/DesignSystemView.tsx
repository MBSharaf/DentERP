import { Check, Copy } from '@phosphor-icons/react'
import { useState } from 'react'
import { BrandMark } from '../components/BrandMark'
import { SpotlightCard } from '../components/SpotlightCard'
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
  const [copiedHex, setCopiedHex] = useState<string | null>(null)

  const copyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex)
    setCopiedHex(hex)
    setTimeout(() => setCopiedHex(null), 1500)
  }

  return (
    <div className="space-y-5">
      {/* Brand Identity Card */}
      <SpotlightCard className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <BrandMark size={58} />
            <div>
              <h2 className="font-display text-2xl font-bold">
                Dent <span style={{ color: 'var(--brand-teal)' }}>ERP</span>
              </h2>
              <p className="mt-0.5 text-sm" style={{ color: 'var(--ink-muted)' }}>
                {t.dsSub}
              </p>
            </div>
          </div>
          <div className="bento-hero flex items-center gap-3.5 px-5 py-3.5">
            <BrandMark size={36} />
            <div className="text-start">
              <p className="font-display text-base font-bold leading-none">
                Dent <span className="text-[#76ABAE]">ERP</span>
              </p>
              <p className="mt-1 text-[11px] text-white/65">{t.brandSubtitle}</p>
            </div>
          </div>
        </div>
      </SpotlightCard>

      {/* 4-Color Palette Grid with Click-to-Copy + Lift Hover */}
      <SpotlightCard interactive={false} className="p-6">
        <h3 className="font-display mb-4 text-base font-bold">{t.dsPaletteTitle}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {CORE_SWATCHES.map((s) => (
            <button
              key={s.hex}
              type="button"
              onClick={() => copyHex(s.hex)}
              className="group/sw cursor-pointer overflow-hidden rounded-2xl border text-start transition-all duration-200 hover:-translate-y-1.5 hover:border-[var(--brand-teal)] hover:shadow-xl"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
            >
              <div
                className="flex h-32 items-end justify-between p-4 transition-transform duration-300 group-hover/sw:scale-[1.02]"
                style={{ backgroundColor: s.hex, color: s.textDark ? '#303841' : '#FFFFFF' }}
              >
                <span className="font-display text-sm font-bold">{s.name}</span>
                <span className="font-mono-code inline-flex items-center gap-1 rounded-xl bg-black/15 px-2.5 py-1 text-xs font-semibold backdrop-blur-sm">
                  <bdi dir="ltr">{s.hex}</bdi>
                  {copiedHex === s.hex ? <Check weight="bold" size={12} /> : <Copy weight="duotone" size={12} />}
                </span>
              </div>
              <div className="p-4">
                <bdi dir="ltr" className="font-mono-code block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {s.rgb}
                </bdi>
                <p className="mt-1.5 text-xs font-medium">{lang === 'ar' ? s.roleAr : s.roleEn}</p>
              </div>
            </button>
          ))}
        </div>
      </SpotlightCard>

      {/* Apple SF Pro / SF Arabic Typography & Interactive Controls */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SpotlightCard className="p-6">
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold">{t.dsTypographyTitle}</h3>
            <p className="font-display text-3xl font-bold">
              {lang === 'ar' ? 'إدارة دقيقة لمعامل الأسنان الحديثة' : 'Precision Dental Lab Operations'}
            </p>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'ar'
                ? 'نظام خطوط Apple الأصلي (SF Pro + SF Arabic) على أجهزة أبل، ومقترن على ويندوز بخطوط Inter Variable وNoto Sans Arabic Variable وDubai المدمجة محليًا بسرعة فائقة وأرقام متساوية العرض.'
                : 'Native Apple typography stack (SF Pro Display + SF Arabic) paired with self-hosted Inter Variable, Noto Sans Arabic Variable, and JetBrains Mono for razor-sharp financial readability.'}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <bdi dir="ltr" className="font-mono-code rounded-xl px-3 py-1.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                CASE-2026-00412
              </bdi>
              <bdi dir="ltr" className="font-num rounded-xl px-3 py-1.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                FDI: 11, 12, 21, 22
              </bdi>
              <bdi dir="ltr" className="font-num rounded-xl px-3 py-1.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                238,450.00 EGP
              </bdi>
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-6">
          <div className="space-y-4">
            <h3 className="font-display text-base font-bold">{t.dsComponentsTitle}</h3>
            <div className="flex flex-wrap gap-2.5">
              <button type="button" className="btn-coral cursor-pointer rounded-2xl px-4 py-2.5 text-xs font-bold">
                {lang === 'ar' ? 'إجراء رئيسي (Coral CTA)' : 'Primary Coral CTA'}
              </button>
              <button
                type="button"
                className="cursor-pointer rounded-2xl px-4 py-2.5 text-xs font-bold text-white transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110"
                style={{ backgroundColor: 'var(--brand-teal-solid)' }}
              >
                {lang === 'ar' ? 'إجراء ثانوي (Teal)' : 'Clinical Teal'}
              </button>
              <button type="button" className="btn-surface cursor-pointer rounded-2xl px-4 py-2.5 text-xs font-bold">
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
                {lang === 'ar' ? 'جاهز للتسليم · Ready' : 'Ready for Delivery'}
              </span>
              <span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
                {lang === 'ar' ? 'دفع جزئي · Partial' : 'Partially Paid'}
              </span>
              <span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                {lang === 'ar' ? 'مستعجل / متأخر · Urgent' : 'Urgent / Overdue'}
              </span>
            </div>
          </div>
        </SpotlightCard>
      </div>
    </div>
  )
}
