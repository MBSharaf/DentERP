import {
  BellRinging,
  CheckCircle,
  ClockCountdown,
  Cube,
  DeviceMobile,
  FlowArrow,
  Kanban,
  Receipt,
  Sparkle,
  WhatsappLogo,
} from '@phosphor-icons/react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'
import { BrandMark, BrandWordmark } from './BrandMark'
import type { CrownStageIndex } from './DentalCrown3D'

const DentalCrown3D = lazy(async () => {
  const m = await import('./DentalCrown3D')
  return { default: m.DentalCrown3D }
})

const VITA_SHADES = [
  { code: 'BL2', hex: '#FAF7F0' },
  { code: 'A1', hex: '#F6F1E2' },
  { code: 'A2', hex: '#EFE4CA' },
  { code: 'A3', hex: '#E6D4B0' },
] as const

interface LandingInteractivePreviewProps {
  lang: Lang
}

/**
 * Live, interactive, theme- and language-reactive Denttag ERP showcase embedded in the Hero.
 * Lets prospective lab owners click CAD/CAM stages & VITA shades on the live 3D crown while
 * inspecting the production board and overlapping Mobile Doctor Portal preview.
 */
export function LandingInteractivePreview({ lang }: LandingInteractivePreviewProps) {
  const [stage, setStage] = useState<CrownStageIndex>(0)
  const [shadeIdx, setShadeIdx] = useState(1)
  const [doctorApproved, setDoctorApproved] = useState(false)

  const t = (ar: string, en: string, fr: string) => pickLang(lang, ar, en, fr)
  const shade = VITA_SHADES[shadeIdx]

  const stageButtons: { idx: CrownStageIndex; label: string }[] = [
    { idx: 0, label: t('تصميم CAD', 'CAD Design', 'CAD 3D') },
    { idx: 1, label: t('خراطة CAM', 'CAM Milling', 'Usinage') },
    { idx: 2, label: t('بورسلين', 'Layering', 'Stratification') },
    { idx: 3, label: t('تلميع نهائي', 'Final Glaze', 'Glaçage') },
  ]

  const sampleCases = [
    {
      code: 'CS-26-0412',
      doctor: t('د. كريم منصور', 'Dr. Karim Mansour', 'Dr Karim Mansour'),
      work: t('زيركونيا كراون · #11-#14', 'Zirconia Crown · #11-#14', 'Couronne Zircone · #11-#14'),
      stageLabel: t('مستعجل · خراطة CAM', 'Urgent · CAM Milling', 'Urgent · Usinage CAM'),
      accent: 'var(--accent-coral)',
      bg: 'var(--bg-coral-tint)',
      textColor: 'var(--accent-coral-ink)',
    },
    {
      code: 'CS-26-0415',
      doctor: t('د. سارة عادل', 'Dr. Sara Adel', 'Dre Sara Adel'),
      work: t('إيماكس فينير · #21-#23', 'Emax Veneer · #21-#23', 'Facette E.max · #21-#23'),
      stageLabel: doctorApproved
        ? t('تم اعتماد الطبيب ✓', 'Doctor Approved ✓', 'Validé par dentiste ✓')
        : t('بانتظار موافقة الطبيب', 'Awaiting Approval', 'Attente validation'),
      accent: doctorApproved ? 'var(--semantic-success)' : '#B45309',
      bg: doctorApproved ? 'var(--semantic-success-bg)' : 'var(--semantic-warning-bg)',
      textColor: doctorApproved ? 'var(--semantic-success)' : 'var(--semantic-warning)',
    },
    {
      code: 'CS-26-0419',
      doctor: t('د. أحمد رشدي', 'Dr. Ahmed Roshdy', 'Dr Ahmed Roshdy'),
      work: t('زرعة Screw-Retained · #36', 'Screw-Retained Implant · #36', 'Implant transvissé · #36'),
      stageLabel: t('فحص الجودة QC', 'Quality Control', 'Contrôle Qualité'),
      accent: 'var(--brand-teal)',
      bg: 'var(--bg-teal-tint)',
      textColor: 'var(--brand-teal-ink)',
    },
  ]

  const preview3dRef = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)

  // Skip heavy 142 KB Three.js WebGL on mobile/tablets (<1024px), Save-Data, Slow 2G/3G, or Reduced Motion
  const canUse3d = (() => {
    if (typeof window === 'undefined') return false
    if (window.innerWidth < 1024) return false
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (conn?.saveData || conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g' || conn?.effectiveType === '3g') {
      return false
    }
    return true
  })()

  useEffect(() => {
    if (!canUse3d || inView) return
    const el = preview3dRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true)
          obs.disconnect()
        }
      },
      { rootMargin: '120px' },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [canUse3d, inView])

  const show3d = canUse3d && inView

  return (
    <div className="relative mx-auto mt-10 max-w-[1160px] pb-2 sm:mt-14">
      {/* Ambient studio halo behind the browser mockup */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -top-10 bottom-8 rounded-[40px] opacity-60 blur-3xl"
        style={{
          background:
            'radial-gradient(50% 60% at 22% 20%, rgba(3, 171, 150, 0.24), transparent 70%), radial-gradient(45% 55% at 80% 75%, rgba(255, 87, 34, 0.14), transparent 70%)',
        }}
      />

      {/* Main Desktop Browser Window */}
      <div
        className="bento-card relative overflow-hidden rounded-[26px] border shadow-2xl"
        style={{
          borderColor: 'var(--border-strong)',
          background: 'var(--bg-surface-solid)',
        }}
      >
        {/* Browser Chrome Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 sm:px-5"
          style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}
        >
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]" />
            <div
              dir="ltr"
              className="font-mono-code ms-2 hidden items-center gap-1.5 rounded-lg border px-3 py-1 text-[11px] sm:inline-flex"
              style={{
                borderColor: 'var(--border-hairline)',
                background: 'var(--bg-surface-solid)',
                color: 'var(--ink-muted)',
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#03AB96]" />
              app.denttag.com/workspace
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            <Sparkle weight="fill" size={13} />
            <span>{t('معاينة تفاعلية حية — جرّب تغيير مراحل الـ 3D واللون', 'Live interactive preview — switch 3D CAD stages & shade', 'Aperçu interactif — testez les étapes 3D et teintes')}</span>
          </div>
        </div>

        {/* App Shell Mockup */}
        <div className="grid grid-cols-1 lg:grid-cols-[210px_1fr]">
          {/* Mini Left Sidebar */}
          <aside
            className="hidden flex-col justify-between border-e p-4 lg:flex"
            style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <BrandMark size={30} />
                <div className="min-w-0">
                  <div className="font-display text-sm font-extrabold leading-tight">
                    <BrandWordmark lang={lang} />
                  </div>
                  <div className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {t('معمل النيل للأسنان', 'Nile Dental Lab', 'Labo Dentaire du Nil')}
                  </div>
                </div>
              </div>

              <div className="space-y-1 text-xs font-semibold">
                {[
                  { icon: Kanban, label: t('لوحة الإنتاج', 'Production Board', 'Production'), active: true },
                  { icon: FlowArrow, label: t('الأقسام والمسارات', 'Dynamic Workflows', 'Workflows'), active: false },
                  { icon: Cube, label: t('التصميمات 3D STL', '3D Designs & STL', 'Designs 3D'), active: false },
                  { icon: DeviceMobile, label: t('بوابة الأطباء', 'Doctor Portal', 'Portail Dentiste'), active: false },
                  { icon: Receipt, label: t('الفواتير والمحاسبة', 'Accounting & ERP', 'Comptabilité'), active: false },
                  { icon: BellRinging, label: t('التنبيهات الذكية', 'Smart Alerts', 'Alertes'), active: false },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <div
                      key={item.label}
                      className="flex items-center gap-2 rounded-xl px-2.5 py-2"
                      style={
                        item.active
                          ? { background: 'var(--nav-active-bg)', color: 'var(--nav-active-fg)' }
                          : { color: 'var(--ink-secondary)' }
                      }
                    >
                      <Icon weight={item.active ? 'fill' : 'duotone'} size={15} />
                      <span className="truncate">{item.label}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div
              className="rounded-xl border p-2.5 text-[11px]"
              style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-solid)' }}
            >
              <div className="flex items-center justify-between font-bold">
                <span>{t('الالتزام بالمواعيد', 'On-Time Rate', 'Ponctualité')}</span>
                <span className="font-num text-[var(--brand-emerald-ink)]">97.4%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--bg-surface-subtle)' }}>
                <div className="h-full w-[94%] rounded-full bg-gradient-to-r from-[#03AB96] to-[#76ABAE]" />
              </div>
            </div>
          </aside>

          {/* Main Workspace Grid */}
          <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 xl:grid-cols-[1.15fr_0.85fr]">
            {/* Left Column: KPI Strip + Live Production Queue */}
            <div className="space-y-4">
              {/* 4 KPI Micro-cards */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: t('حالات نشطة', 'Active Cases', 'Cas actifs'), val: '148', delta: '+12%', color: '#027A6C' },
                  { label: t('بانتظار الطبيب', 'Awaiting Doc', 'Attente Dr'), val: doctorApproved ? '5' : '6', delta: t('رابط واتساب', 'WhatsApp', 'WhatsApp'), color: '#B45309' },
                  { label: t('جاهز للتسليم', 'Ready Today', 'Prêts'), val: '24', delta: '97.4%', color: '#0369A1' },
                  { label: t('إيراد الشهر', 'Monthly Rev.', 'Revenu'), val: '284K', delta: t('ج.م', 'EGP', 'EGP'), color: '#C2410C' },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-2xl border p-3 text-start"
                    style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}
                  >
                    <p className="truncate text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                      {k.label}
                    </p>
                    <div className="mt-1 flex items-baseline justify-between gap-1">
                      <span className="font-num text-lg font-extrabold">{k.val}</span>
                      <span className="text-[11px] font-bold" style={{ color: k.color }}>
                        {k.delta}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Production Cases List */}
              <div
                className="rounded-2xl border p-3.5"
                style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Kanban weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
                    <span className="text-xs font-extrabold">
                      {t('قائمة الإنتاج المباشرة — الأولوية للمستعجل', 'Live Production Queue — Urgent First', 'File de production — Urgents en tête')}
                    </span>
                  </div>
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                    style={{ background: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
                  >
                    {t('مباشر', 'LIVE', 'LIVE')}
                  </span>
                </div>

                <div className="space-y-2">
                  {sampleCases.map((c) => (
                    <div
                      key={c.code}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition"
                      style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-solid)' }}
                    >
                      <div className="min-w-0 text-start">
                        <div className="flex items-center gap-2">
                          <span dir="ltr" className="font-mono-code text-[11px] font-extrabold" style={{ color: 'var(--brand-teal-ink)' }}>
                            {c.code}
                          </span>
                          <span className="truncate text-xs font-bold">{c.doctor}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {c.work}
                        </p>
                      </div>
                      <span
                        className="rounded-full px-2.5 py-1 text-[11px] font-bold"
                        style={{ background: c.bg, color: c.textColor }}
                      >
                        {c.stageLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Integrated Live Mobile Doctor Portal Card (Zero overlap on 3D CAD/CAM VITA Shade buttons!) */}
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 shadow-sm"
                style={{
                  borderColor: 'rgba(3, 171, 150, 0.35)',
                  background: 'var(--bg-surface-2)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#25D366]/15 text-[#16A34A]">
                    <WhatsappLogo weight="fill" size={20} />
                  </span>
                  <div className="text-start">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-extrabold">{t('بوابة الطبيب — موبايل', 'Doctor Portal · Mobile', 'Portail Dentiste · Mobile')}</p>
                      <ClockCountdown weight="duotone" size={14} style={{ color: 'var(--brand-teal-ink)' }} />
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {t('د. سارة عادل · حالة CS-26-0415 · التصميم V2 جاهز للمراجعة', 'Dr. Sara Adel · CS-26-0415 · Design V2 ready', 'Dre Sara Adel · CS-26-0415 · Design V2 prêt')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDoctorApproved((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold text-white transition active:scale-95"
                  style={{
                    background: doctorApproved ? '#15803D' : '#027A6C',
                  }}
                >
                  <CheckCircle weight="bold" size={15} />
                  {doctorApproved
                    ? t('تم اعتماد التصميم ✓', 'Approved ✓', 'Validé ✓')
                    : t('اعتماد التصميم الآن', 'Approve Design', 'Valider le design')}
                </button>
              </div>
            </div>

            {/* Right Column: Interactive 3D CAD/CAM Crown Studio */}
            <div className="bento-hero flex flex-col justify-between overflow-hidden rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-start">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#9FD0D3]">
                    {t('معاينة CAD / CAM ثلاثية الأبعاد', 'Interactive 3D CAD/CAM Engine', 'Moteur CAD/CAM 3D')}
                  </p>
                  <p className="text-xs font-extrabold text-white">
                    {t('زيركونيا مولار · اسحب للدوران 360°', 'Zirconia Molar · Drag to Orbit 360°', 'Molaire Zircone · Glisser 360°')}
                  </p>
                </div>
                <span className="font-mono-code rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold text-[#8CEAE0]">
                  VITA {shade.code}
                </span>
              </div>

              {/* 3D Canvas */}
              <div ref={preview3dRef} className="relative my-1 h-[195px] w-full sm:h-[215px]">
                {show3d ? (
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center text-xs text-white/60">
                        {t('جاري تحميل نموذج 3D...', 'Loading 3D Crown...', 'Chargement 3D...')}
                      </div>
                    }
                  >
                    <DentalCrown3D stage={stage} shadeHex={shade.hex} interactive className="h-full w-full" />
                  </Suspense>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                    <BrandMark size={84} variant="dark" />
                    <span className="text-[11px] font-semibold text-white/75">
                      {t('معاينة STL / OBJ / PLY متكاملة', 'Built-in STL / OBJ / PLY 3D Viewer', 'Visionneuse 3D STL / OBJ / PLY')}
                    </span>
                  </div>
                )}
              </div>

              {/* Interactive Controls: 4 Stages + VITA Shades */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {stageButtons.map((b) => {
                    const active = stage === b.idx
                    return (
                      <button
                        key={b.idx}
                        type="button"
                        onClick={() => setStage(b.idx)}
                        className="cursor-pointer rounded-xl px-2 py-1.5 text-[11px] font-bold transition"
                        style={{
                          background: active ? '#027A6C' : 'rgba(255,255,255,0.08)',
                          color: active ? '#ffffff' : 'rgba(255,255,255,0.78)',
                        }}
                      >
                        {b.label}
                      </button>
                    )
                  })}
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white/6 px-3 py-1.5">
                  <span className="text-[11px] font-semibold text-white/70">
                    {t('درجة اللون VITA:', 'VITA Shade:', 'Teinte VITA :')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {VITA_SHADES.map((s, i) => (
                      <button
                        key={s.code}
                        type="button"
                        onClick={() => {
                          setShadeIdx(i)
                          if (stage < 2) setStage(3)
                        }}
                        className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold transition"
                        style={{
                          background: shadeIdx === i ? 'rgba(255,255,255,0.22)' : 'transparent',
                          color: '#ffffff',
                        }}
                      >
                        <span className="h-2.5 w-2.5 rounded-full border border-white/40" style={{ background: s.hex }} />
                        <span>{s.code}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
