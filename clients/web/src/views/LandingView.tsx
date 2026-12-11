import {
  Archive,
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  Barcode,
  BellRinging,
  CaretDown,
  ChartLineUp,
  ChatCircleDots,
  Check,
  CheckCircle,
  Coins,
  Cube,
  Database,
  DeviceMobile,
  EnvelopeSimple,
  Factory,
  FlowArrow,
  Kanban,
  List,
  LockKey,
  MapPin,
  MoonStars,
  Package,
  PaperPlaneTilt,
  Phone,
  Receipt,
  ShieldCheck,
  Sparkle,
  SunHorizon,
  UploadSimple,
  UsersThree,
  WhatsappLogo,
  X,
} from '@phosphor-icons/react'
import { useEffect, useState, type FormEvent } from 'react'
import { authedFetch } from '../api/client'
import { pickLang } from '../api/enums'
import type { components } from '../api/schema'
import { BrandMark, BrandWordmark } from '../components/BrandMark'
import { LandingInteractivePreview } from '../components/LandingInteractivePreview'
import { SiteFooter } from '../components/SiteFooter'
import {
  ALL_PLAN_INCLUDES,
  FAQ_ITEMS,
  HERO_METRICS,
  JOURNEY_STEPS,
  NAV_ANCHORS,
  PRICING_PLANS,
  tr3,
  WORKFLOW_MARQUEE_STAGES,
} from '../content/landingContent'
import {
  OFFICE_ADDRESS,
  OFFICE_MAP_URL,
  SUPPORT_EMAIL,
  SUPPORT_PHONE,
  SUPPORT_PHONE_INTL,
} from '../content/legalDocs'
import type { Lang, Theme } from '../i18n/translations'
import { appHref, legalPath, navigatePublic } from '../lib/publicRoutes'

interface LandingViewProps {
  lang: Lang
  theme: Theme
  onSelectLang: (lang: Lang) => void
  onToggleTheme: () => void
  isAuthenticated?: boolean
}

const WHATSAPP_NUMBER = SUPPORT_PHONE_INTL.replace('+', '')

function fmtEgp(n: number): string {
  return n.toLocaleString('en-US')
}

export function LandingView({
  lang,
  theme,
  onSelectLang,
  onToggleTheme,
  isAuthenticated = false,
}: LandingViewProps) {
  const [scrolled, setScrolled] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeJourney, setActiveJourney] = useState(0)
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  // Live Demo / Contact form state wired to real POST /api/v1/public/contact
  const [fullName, setFullName] = useState('')
  const [labName, setLabName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [website, setWebsite] = useState('')
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [contactError, setContactError] = useState<string | null>(null)

  const t = (ar: string, en: string, fr: string) => pickLang(lang, ar, en, fr)
  const isAr = lang === 'ar'
  const ForwardArrow = isAr ? ArrowLeft : ArrowRight

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false)
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const handleDemoSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!fullName.trim()) {
      setContactError(t('من فضلك اكتب اسمك.', 'Please enter your name.', 'Veuillez saisir votre nom.'))
      return
    }
    if (!phone.trim() && !email.trim()) {
      setContactError(
        t(
          'اكتب رقم الموبايل / واتساب أو البريد الإلكتروني لنتمكن من التواصل معك.',
          'Please enter a phone/WhatsApp number or email so we can reach you.',
          'Veuillez saisir un numéro de téléphone ou un e-mail.',
        ),
      )
      return
    }
    const finalMsg =
      message.trim().length >= 10
        ? message.trim()
        : `${subject || t('طلب عرض توضيحي لنظام دنت تاج', 'Denttag Live Demo Request', 'Demande de démo Denttag')} — ${labName || fullName}`.padEnd(20, '.')

    setContactError(null)
    setContactStatus('sending')
    try {
      const body: components['schemas']['SubmitContactMessageRequest'] = {
        fullName: fullName.trim(),
        email: email.trim() || null,
        phone: phone.trim() || null,
        labName: labName.trim() || null,
        subject: subject.trim() || t('طلب عرض توضيحي من الموقع', 'Website Demo Request', 'Demande de démo'),
        message: finalMsg,
        website: website || null,
      }
      const res = await authedFetch('/api/v1/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        if (res.status === 429) {
          setContactError(t('محاولات كثيرة متتالية، انتظر دقيقة وحاول مجدداً.', 'Too many requests. Please wait a minute.', 'Trop de tentatives. Veuillez patienter.'))
        } else {
          setContactError(t('تأكد من صحة البيانات وحاول مرة أخرى.', 'Please verify your details and try again.', 'Vérifiez vos informations et réessayez.'))
        }
        setContactStatus('idle')
        return
      }
      setContactStatus('sent')
      setFullName('')
      setLabName('')
      setPhone('')
      setEmail('')
      setSubject('')
      setMessage('')
    } catch {
      setContactError(t('تعذر الإرسال حالياً، يمكنك التواصل مباشرة عبر واتساب.', 'Could not send right now—feel free to message us on WhatsApp.', 'Envoi impossible pour le moment. Contactez-nous sur WhatsApp.'))
      setContactStatus('idle')
    }
  }

  const currentStep = JOURNEY_STEPS[activeJourney] ?? JOURNEY_STEPS[0]
  const whatsappText = encodeURIComponent(
    t(
      'أهلاً فريق دنت تاج، أريد الاستفسار عن النظام وطلب عرض توضيحي لمعمل أسنان.',
      'Hello Denttag team, I would like a live demo of Denttag Dental Lab ERP.',
      'Bonjour l’équipe Denttag, je souhaite une démonstration de Denttag ERP.',
    ),
  )

  const inputCls =
    'w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:border-[#03AB96] focus:ring-2 focus:ring-[#03AB96]/20'
  const inputStyle = {
    borderColor: 'var(--border-hairline)',
    background: 'var(--bg-surface-2)',
    color: 'var(--ink-primary)',
  }

  return (
    <div id="top" className="min-h-screen" style={{ color: 'var(--ink-primary)' }}>
      {/* ======================== STICKY FROSTED HEADER ======================== */}
      <header
        className={`sticky top-0 z-50 transition-all duration-200 ${scrolled ? 'border-b backdrop-blur-xl' : ''}`}
        style={{
          background: scrolled ? 'var(--bg-surface-1)' : 'transparent',
          borderColor: scrolled ? 'var(--border-hairline)' : 'transparent',
        }}
      >
        <div className="mx-auto flex h-[74px] max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => scrollToSection('top')}
            className="flex shrink-0 cursor-pointer items-center gap-2.5"
          >
            <BrandMark size={40} />
            <div className="text-start">
              <div className="font-display text-lg font-extrabold leading-tight">
                <BrandWordmark lang={lang} />
              </div>
              <div className="hidden text-[11px] font-semibold sm:block" style={{ color: 'var(--ink-muted)' }}>
                {t('نظام ERP لمعامل الأسنان', 'Dental Lab Cloud ERP', 'ERP Laboratoire Dentaire')}
              </div>
            </div>
          </button>

          {/* Center Anchor Links */}
          <nav aria-label={t('روابط الصفحة', 'Main navigation', 'Navigation')} className="hidden items-center gap-1 lg:flex">
            {NAV_ANCHORS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="cursor-pointer rounded-xl px-3 py-2 text-xs font-bold transition hover:bg-[var(--bg-surface-hover)]"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {tr3(item.label, lang)}
              </button>
            ))}
          </nav>

          {/* Right Controls: Language + Theme + Login + Start Free */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Segmented Language Pill */}
            <div
              className="hidden items-center overflow-hidden rounded-xl border p-0.5 sm:inline-flex"
              style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}
            >
              {(['ar', 'en', 'fr'] as Lang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onSelectLang(code)}
                  className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-extrabold transition"
                  style={{
                    background: lang === code ? 'var(--brand-emerald-ink)' : 'transparent',
                    color: lang === code ? '#ffffff' : 'var(--ink-secondary)',
                  }}
                >
                  {code === 'ar' ? 'ع' : code.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? t('الوضع الداكن', 'Dark mode', 'Mode sombre') : t('الوضع الفاتح', 'Light mode', 'Mode clair')}
              className="btn-surface flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl"
            >
              {theme === 'light' ? <MoonStars weight="duotone" size={17} /> : <SunHorizon weight="duotone" size={17} className="text-[#FF7043]" />}
            </button>

            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => navigatePublic('/')}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
              >
                <span>{t('لوحة التحكم', 'Open Dashboard', 'Tableau de bord')}</span>
                <ForwardArrow weight="bold" size={14} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigatePublic('/login')}
                  className="btn-surface hidden cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold sm:inline-flex"
                >
                  {t('تسجيل الدخول', 'Log in', 'Connexion')}
                </button>
                <button
                  type="button"
                  onClick={() => navigatePublic('/signup')}
                  className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold sm:px-4"
                >
                  <span>{t('ابدأ مجاناً', 'Start Free', 'Essai gratuit')}</span>
                  <ForwardArrow weight="bold" size={14} />
                </button>
              </>
            )}

            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={t('القائمة', 'Menu', 'Menu')}
              className="btn-surface flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl lg:hidden"
            >
              {mobileMenuOpen ? <X weight="bold" size={18} /> : <List weight="bold" size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div
            className="border-t px-4 py-4 shadow-xl lg:hidden"
            style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-solid)' }}
          >
            <div className="flex flex-col gap-1">
              {NAV_ANCHORS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="cursor-pointer rounded-xl px-3 py-2.5 text-start text-sm font-bold hover:bg-[var(--bg-surface-hover)]"
                >
                  {tr3(item.label, lang)}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-center gap-1">
                {(['ar', 'en', 'fr'] as Lang[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onSelectLang(code)}
                    className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-extrabold"
                    style={{
                      background: lang === code ? 'var(--brand-emerald-ink)' : 'var(--bg-surface-2)',
                      color: lang === code ? '#ffffff' : 'var(--ink-secondary)',
                    }}
                  >
                    {code === 'ar' ? 'العربية' : code === 'en' ? 'English' : 'Français'}
                  </button>
                ))}
              </div>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    navigatePublic('/login')
                  }}
                  className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
                >
                  {t('تسجيل الدخول', 'Log in', 'Connexion')}
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ======================== HERO SECTION ======================== */}
      <section className="denttag-grid-bg relative overflow-hidden pt-10 pb-14 sm:pt-16 sm:pb-20">
        {/* Radial Hero Glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 start-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full opacity-35 blur-3xl rtl:translate-x-1/2"
          style={{
            background: 'radial-gradient(circle, rgba(3, 171, 150, 0.42) 0%, rgba(118, 171, 174, 0.14) 45%, transparent 72%)',
          }}
        />

        <div className="relative mx-auto max-w-[1240px] px-4 text-center sm:px-6">
          {/* Eyebrow Pill */}
          <div
            className="mx-auto inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-bold shadow-xs"
            style={{
              borderColor: 'rgba(3, 171, 150, 0.32)',
              background: 'var(--bg-surface-solid)',
              color: 'var(--brand-teal-ink)',
            }}
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#03AB96]" />
            <span>
              {t(
                'نظام ERP السحابي المتكامل لإدارة معامل الأسنان الحديثة',
                'The All-in-One Cloud ERP for Modern Dental Laboratories',
                'L’ERP Cloud tout-en-un pour laboratoires de prothèse dentaire',
              )}
            </span>
          </div>

          {/* Main Display H1 */}
          <h1 className="font-display mx-auto mt-6 max-w-4xl text-3xl font-extrabold leading-[1.18] sm:text-5xl lg:text-[56px]">
            {t('أدر معملك بالكامل من نظام واحد — ', 'Run your entire dental lab in one system — ', 'Pilotez tout votre laboratoire — ')}
            <span
              className="bg-clip-text text-transparent"
              style={{
                backgroundImage:
                  theme === 'dark'
                    ? 'linear-gradient(135deg, #2DD4BF 0%, #76ABAE 52%, #FF8A65 100%)'
                    : 'linear-gradient(135deg, #03AB96 0%, #112B47 62%, #FF5722 100%)',
              }}
            >
              {t('من استلام الحالة حتى التسليم والحسابات', 'from case intake to delivery & accounting', 'de la réception à la facturation')}
            </span>
          </h1>

          {/* Subheadline */}
          <p
            className="mx-auto mt-5 max-w-2xl text-sm leading-7 sm:text-base sm:leading-8"
            style={{ color: 'var(--ink-secondary)' }}
          >
            {t(
              'وداعاً للورق وجروبات واتساب وملفات الإكسيل. دنت تاج يربط أقسام معملك بمسارات إنتاج ديناميكية، بوابة طبيب بضغطة واتساب، اعتماد تصميمات 3D، تصنيع خارجي، مخزون بلوكات، وفواتير ومحاسبة وعمولات الفنيين في منظومة واحدة.',
              'Replace paper tickets, WhatsApp chaos, and spreadsheets. Denttag unites custom department workflows, 1-tap WhatsApp Doctor Portal, 3D STL design approvals, outsourcing, milling block stock, invoicing, double-entry accounting, and technician payroll.',
              'Remplacez le papier, WhatsApp et Excel. Denttag réunit workflows dynamiques, Portail Dentiste par WhatsApp, validation 3D STL, sous-traitance, stock de blocs, facturation et comptabilité.',
            )}
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigatePublic('/signup')}
              className="btn-coral inline-flex cursor-pointer items-center gap-2 rounded-2xl px-7 py-3.5 text-sm font-extrabold sm:text-base"
            >
              <Sparkle weight="fill" size={18} />
              <span>{t('ابدأ تجربتك المجانية 30 يوم', 'Start 30-Day Free Trial', 'Essai gratuit 30 jours')}</span>
              <ForwardArrow weight="bold" size={16} />
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('demo-contact')}
              className="btn-surface inline-flex cursor-pointer items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold sm:text-base"
            >
              <WhatsappLogo weight="duotone" size={19} className="text-[#16A34A]" />
              <span>{t('احجز عرضاً توضيحياً لمعملك', 'Book a Live Demo', 'Réserver une démo')}</span>
            </button>
          </div>

          {/* Trust Micro-Checklist */}
          <div
            className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold"
            style={{ color: 'var(--ink-muted)' }}
          >
            {[
              t('تجربة مجانية 30 يوماً بدون كارت', '30-day free trial · no credit card', 'Essai gratuit 30 jours sans carte'),
              t('يعمل على الكمبيوتر والموبايل (PWA)', 'Desktop, tablet & mobile PWA', 'PC, tablette et mobile PWA'),
              t('عربي · English · Français', 'العربية · English · Français', 'العربية · English · Français'),
              t('عزل كامل للبيانات ونسخ احتياطي يومي', 'Strict lab isolation & daily backups', 'Isolation stricte & sauvegardes'),
            ].map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                <CheckCircle weight="fill" size={15} className="text-[var(--brand-emerald-ink)]" />
                <span>{item}</span>
              </span>
            ))}
          </div>

          {/* LIVE INTERACTIVE ERP + 3D CROWN + DOCTOR PORTAL PREVIEW */}
          <LandingInteractivePreview lang={lang} />
        </div>

        {/* Infinite Workflow Stage Ticker (always LTR flow so translateX(-50%) loops seamlessly) */}
        <div
          dir="ltr"
          className="relative mt-10 overflow-hidden border-y py-3.5"
          style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-1)' }}
        >
          <div className="denttag-marquee-track items-center gap-3">
            {[...WORKFLOW_MARQUEE_STAGES, ...WORKFLOW_MARQUEE_STAGES].map((stage, idx) => (
              <div key={`${stage.en}-${idx}`} className="flex items-center gap-3">
                <span
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-bold"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    background: 'var(--bg-surface-solid)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <span className="h-2 w-2 rounded-full bg-[#03AB96]" />
                  {tr3(stage, lang)}
                </span>
                <span className="h-px w-6 bg-[#03AB96]/40" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ======================== KPI IMPACT STRIP ======================== */}
      <section className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HERO_METRICS.map((m) => (
            <div key={m.label.en} className="bento-card bento-card-interactive p-5">
              <p className="font-display text-2xl font-extrabold sm:text-3xl" style={{ color: 'var(--brand-emerald-ink)' }}>
                {tr3(m.value, lang)}
              </p>
              <h2 className="mt-2 text-sm font-extrabold">{tr3(m.label, lang)}</h2>
              <p className="mt-1 text-xs leading-6" style={{ color: 'var(--ink-muted)' }}>
                {tr3(m.sub, lang)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ======================== BENTO FEATURES GRID ======================== */}
      <section id="features" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold"
            style={{ background: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
          >
            <Sparkle weight="fill" size={13} />
            {t('كل ما يحتاجه معملك', 'Everything your dental lab needs', 'Tout ce dont votre labo a besoin')}
          </span>
          <h2 className="font-display mt-3 text-2xl font-extrabold sm:text-4xl">
            {t(
              'منظومة واحدة مترابطة بدل 6 برامج وملفات متفرقة',
              'One unified operating system instead of scattered spreadsheets & chats',
              'Un seul système intégré au lieu d’outils dispersés',
            )}
          </h2>
          <p className="mt-3 text-sm leading-7 sm:text-base" style={{ color: 'var(--ink-secondary)' }}>
            {t(
              'كل وحدة في دنت تاج متصلة فعلياً بباقي النظام: من مخطط الأسنان والتصميمات ثلاثية الأبعاد، حتى المخزن والفواتير والمحاسبة.',
              'Every module inside Denttag shares live data—from the 32-tooth chart and 3D CAD revisions to inventory blocks, outsourcing, and financial ledgers.',
              'Chaque module partage les données en temps réel : schéma dentaire, modèles 3D, sous-traitance, stocks et comptabilité.',
            )}
          </p>
        </div>

        {/* 12-Col Responsive Bento Grid */}
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
          {/* Card 1: Dynamic Workflows & Department Dashboards (Large 7-col hero card) */}
          <div className="bento-card bento-card-interactive flex flex-col justify-between p-6 md:col-span-6 lg:col-span-7">
            <div>
              <div className="mb-3 flex items-center gap-2.5">
                <span className="icon-badge h-11 w-11" style={{ background: 'var(--bg-teal-tint)', color: 'var(--brand-emerald-ink)' }}>
                  <FlowArrow weight="duotone" size={24} />
                </span>
                <div>
                  <h3 className="text-base font-extrabold">
                    {t('أقسام ومسارات إنتاج ديناميكية بالكامل', 'Dynamic Departments & Drag-and-Drop Workflows', 'Départements & Workflows Dynamiques')}
                  </h3>
                  <p className="text-xs font-semibold" style={{ color: 'var(--brand-teal-ink)' }}>
                    {t('كل خدمة لها مسارها — وكل قسم له لوحته المستقلة', 'Custom routes per service · Dedicated board per department', 'Parcours sur mesure par service · Tableau par département')}
                  </p>
                </div>
              </div>
              <p className="text-xs leading-6 sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
                {t(
                  'أنشئ أقسام معملك (الاستقبال، المسح، التصميم، الخراطة، البورسلين، الجودة...) واربط كل خدمة بمسارها الخاص مع قواعد الإلزام وموافقة المدير ومنع التخطي، بينما يرى كل قسم حالاته والمستعجل منها في الأعلى.',
                  'Create your own lab departments, drag-and-drop stages per service (Zirconia, Emax, Implant, Denture), enforce mandatory stage rules, and give every team a live queue with urgent cases pinned on top.',
                  'Créez vos départements et vos étapes par service, verrouillez les étapes obligatoires et offrez à chaque équipe son tableau en direct.',
                )}
              </p>
            </div>

            {/* Mini Live Kanban Illustration */}
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { name: t('الاستقبال', 'Reception', 'Réception'), count: 14, tag: t('جديد', 'New', 'Nouveau'), urgent: false },
                { name: t('تصميم CAD', 'CAD Design', 'CAD 3D'), count: 9, tag: t('مستعجل', 'Urgent', 'Urgent'), urgent: true },
                { name: t('خراطة CAM', 'CAM Milling', 'Usinage'), count: 12, tag: t('زيركونيا', 'Zirconia', 'Zircone'), urgent: false },
                { name: t('فحص QC', 'Quality QC', 'Qualité'), count: 7, tag: t('جاهز', 'Ready', 'Prêt'), urgent: false },
              ].map((col) => (
                <div
                  key={col.name}
                  className="rounded-xl border p-2.5"
                  style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}
                >
                  <div className="flex items-center justify-between text-[11px] font-extrabold">
                    <span className="truncate">{col.name}</span>
                    <span className="font-num rounded-md px-1.5 py-0.5 text-[11px]" style={{ background: 'var(--bg-surface-solid)' }}>
                      {col.count}
                    </span>
                  </div>
                  <div
                    className="mt-2 rounded-lg px-2 py-1 text-[11px] font-bold"
                    style={{
                      background: col.urgent ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)',
                      color: col.urgent ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)',
                    }}
                  >
                    {col.tag}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Card 2: 3D Design Approval & Revision Loop (5-col) */}
          <div className="bento-card bento-card-interactive flex flex-col justify-between p-6 md:col-span-6 lg:col-span-5">
            <div>
              <div className="mb-3 flex items-center gap-2.5">
                <span className="icon-badge h-11 w-11" style={{ background: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}>
                  <Cube weight="duotone" size={24} />
                </span>
                <h3 className="text-base font-extrabold">
                  {t('اعتماد التصميمات 3D وإدارة الإصدارات', '3D Design Approval & Revisions', 'Validation 3D & Révisions')}
                </h3>
              </div>
              <p className="text-xs leading-6 sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
                {t(
                  'رفع ملفات STL / OBJ / PLY / PDF والصور حتى 50 ميجابايت مع معاينة 3D فورية، حفظ الإصدارات V1 / V2 / V3، إرسالها للطبيب، فتح المرحلة التالية عند الموافقة أو العودة للتعديل تلقائياً.',
                  'Upload STL, OBJ, PLY, PDF & images up to 50 MB with built-in 3D preview. Preserve V1, V2, V3 revisions—doctor approval unlocks milling, while revision requests loop back cleanly with reference photos.',
                  'Importez STL, OBJ, PLY, PDF et images jusqu’à 50 Mo avec aperçu 3D, versions V1/V2/V3 et boucle de validation automatique.',
                )}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {['STL 3D', 'OBJ', 'PLY', 'PDF', 'V1 → V2 → V3', t('موافقة الطبيب', 'Doctor Sign-off', 'Validation')].map((chip) => (
                <span
                  key={chip}
                  className="rounded-lg border px-2.5 py-1 text-[11px] font-bold"
                  style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)', color: 'var(--ink-primary)' }}
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>

          {/* Card 3: 32-Tooth Chart & QR Stickers (4-col) */}
          <div className="bento-card bento-card-interactive p-5 md:col-span-3 lg:col-span-4">
            <span className="icon-badge mb-3 h-10 w-10" style={{ background: 'var(--bg-teal-tint)', color: 'var(--brand-emerald-ink)' }}>
              <Barcode weight="duotone" size={22} />
            </span>
            <h3 className="text-sm font-extrabold">{t('مخطط 32 سن وباركود QR للعلب', '32-Tooth FDI Chart & QR Labels', 'Schéma 32 dents & QR')}</h3>
            <p className="mt-1.5 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
              {t(
                'تحديد دقيق لكل سن ولون VITA وخامة، مع طباعة تذاكر QR / A5 ومسح العلبة بكاميرا الموبايل لتحديث المرحلة في ثانية.',
                'Select exact teeth, VITA shades & materials, print QR box stickers, and scan from any phone to pull up or advance cases instantly.',
                'Sélection précise par dent et teinte VITA, étiquettes QR imprimables et scan instantané sur mobile.',
              )}
            </p>
            <div className="mt-3 flex flex-wrap gap-1" dir="ltr">
              {['#11', '#12', '#21', '#22', 'A2', 'QR'].map((x) => (
                <span key={x} className="font-mono-code rounded-md px-2 py-0.5 text-[11px] font-bold" style={{ background: 'var(--bg-surface-2)', color: 'var(--brand-teal-ink)' }}>
                  {x}
                </span>
              ))}
            </div>
          </div>

          {/* Card 4: External Manufacturing / Outsourcing (4-col) */}
          <div className="bento-card bento-card-interactive p-5 md:col-span-3 lg:col-span-4">
            <span className="icon-badge mb-3 h-10 w-10" style={{ background: 'var(--semantic-info-bg)', color: 'var(--semantic-info)' }}>
              <Factory weight="duotone" size={22} />
            </span>
            <h3 className="text-sm font-extrabold">{t('إدارة التصنيع الخارجي والموردين', 'External Manufacturing & Vendors', 'Sous-traitance externe')}</h3>
            <p className="mt-1.5 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
              {t(
                'أرسل أسناناً محددة لمراكز الخراطة برابط معزول عبر واتساب، مع دعم الاستلام الجزئي (3 من 5 وحدات)، فحص الجودة، وربط محاسبي دون تكرار.',
                'Outsource selected teeth to partner milling centers via an isolated WhatsApp link with 13 lifecycle stages, partial receiving, QC & idempotent accounting.',
                'Sous-traitez des dents précises via un lien sécurisé avec réception partielle, contrôle qualité et synchronisation comptable.',
              )}
            </p>
          </div>

          {/* Card 5: Item-Level Remake & Quality Reports (4-col) */}
          <div className="bento-card bento-card-interactive p-5 md:col-span-6 lg:col-span-4">
            <span className="icon-badge mb-3 h-10 w-10" style={{ background: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
              <ArrowCounterClockwise weight="duotone" size={22} />
            </span>
            <h3 className="text-sm font-extrabold">{t('إعادة التصنيع على مستوى السن الواحد', 'Item-Level Partial Remakes', 'Reprises par élément')}</h3>
            <p className="mt-1.5 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
              {t(
                'إعادة تصنيع حالة كاملة أو سن واحد فقط مع تحديد السبب والطرف المسؤول (معمل / عيادة / مورد) وتقارير نسبة الإعادة لكل فني وقسم.',
                'Trigger full or single-tooth remakes with customizable reasons, fault attribution, Free/Paid cost rules without double-billing, and technician quality analytics.',
                'Lancez une reprise totale ou sur une seule dent avec cause, responsabilité, gestion des coûts et rapports qualité.',
              )}
            </p>
          </div>

          {/* Card 6: Accounting, Invoices & Technician Payroll (Large 7-col card) */}
          <div className="bento-card bento-card-interactive flex flex-col justify-between p-6 md:col-span-6 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="icon-badge h-11 w-11" style={{ background: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                  <Coins weight="duotone" size={24} />
                </span>
                <div>
                  <h3 className="text-base font-extrabold">
                    {t('الفواتير، المحاسبة المزدوجة، وعمولات الفنيين', 'Invoicing, Double-Entry Accounting & Payroll', 'Facturation, Comptabilité & Paie')}
                  </h3>
                  <p className="text-xs font-semibold" style={{ color: 'var(--semantic-success)' }}>
                    {t('الميزة التي تحول برنامجك إلى ERP مالي حقيقي', 'Full financial ERP built right into your production floor', 'Un véritable ERP financier intégré à la production')}
                  </p>
                </div>
              </div>
              <span
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold"
                style={{ background: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
              >
                <LockKey weight="bold" size={12} />
                {t('قفل مالي برقم سري PIN', 'PIN Finance Privacy Lock', 'Verrou financier PIN')}
              </span>
            </div>
            <p className="mt-3 text-xs leading-6 sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
              {t(
                'أصدر فواتير مفردة أو مجمعة بشعار معملك، تابع مستحقات الأطباء والموردين والمصروفات والقيود المحاسبية التلقائية، واحسب رواتب وعمولات الفنيين بدقة — مع زر قفل فوري لإخفاء الأرقام المالية عند وقوف أي شخص بجانبك.',
                'Issue single or consolidated lab-branded invoices, track doctor balances, supplier payables, expenses, and auto-posted double-entry journals—plus automated technician commissions and a 1-click PIN Finance Privacy Lock.',
                'Éditez des factures personnalisées, suivez les soldes dentistes/fournisseurs, écritures automatiques et commissions des prothésistes avec verrou PIN.',
              )}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { icon: Receipt, label: t('فواتير مجمعة', 'Consolidated Invoices', 'Factures groupées') },
                { icon: ChartLineUp, label: t('أرباح وخسائر', 'P&L & Cashflow', 'Bilan & Trésorerie') },
                { icon: UsersThree, label: t('عمولات الفنيين', 'Tech Commissions', 'Commissions') },
                { icon: Package, label: t('بلوكات ومخزون', 'Blocks & Stock', 'Blocs & Stock') },
              ].map((x) => {
                const Icon = x.icon
                return (
                  <div
                    key={x.label}
                    className="flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold"
                    style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}
                  >
                    <Icon weight="duotone" size={16} style={{ color: 'var(--brand-emerald-ink)' }} />
                    <span className="truncate">{x.label}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Card 7: Smart Notifications & Data Import/Export (5-col) */}
          <div className="bento-card bento-card-interactive flex flex-col justify-between p-6 md:col-span-6 lg:col-span-5">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="icon-badge h-10 w-10 shrink-0" style={{ background: 'var(--bg-teal-tint)', color: 'var(--brand-emerald-ink)' }}>
                  <BellRinging weight="duotone" size={21} />
                </span>
                <div>
                  <h3 className="text-sm font-extrabold">
                    {t('مركز إشعارات ذكي وتذكيرات تلقائية', 'Event-Based Alerts & Smart Reminders', 'Centre de notifications & Rappels')}
                  </h3>
                  <p className="mt-1 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
                    {t(
                      '9 تصنيفات فورية + تذكيرات تلقائية قابلة للتخصيص عند تأخر موافقة الطبيب (24/48 ساعة) أو تأخر التسليم أو انخفاض المخزون، مع حجب التنبيهات المالية عن غير المصرح لهم.',
                      '9 real-time alert categories + customizable reminders for pending approvals (24h/48h), overdue deliveries, and low stock—strictly filtered by staff role.',
                      '9 catégories d’alertes + rappels automatiques personnalisables, filtrés par rôle.',
                    )}
                  </p>
                </div>
              </div>

              <div className="border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-start gap-3">
                  <span className="icon-badge h-10 w-10 shrink-0" style={{ background: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}>
                    <Archive weight="duotone" size={21} />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold">
                      {t('استيراد أطباء CSV وتصدير ZIP كامل', 'Doctor CSV Import & Full Lab ZIP Export', 'Import CSV & Export ZIP complet')}
                    </h3>
                    <p className="mt-1 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
                      {t(
                        'معالج استيراد عربي UTF-8 من 9 خطوات + تصدير 12 كياناً بصيغ Excel/CSV/JSON + نسخة ZIP شاملة لمرفقات وبيانات معملك في أي وقت.',
                        '9-step UTF-8 CSV wizard with safe duplicate handling, 12-entity Excel/CSV/JSON export, and 1-click full tenant ZIP backup.',
                        'Assistant CSV UTF-8 en 9 étapes, export Excel/CSV/JSON et sauvegarde ZIP complète.',
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ======================== INTERACTIVE CASE JOURNEY ======================== */}
      <section id="journey" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold"
            style={{ background: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
          >
            <Kanban weight="duotone" size={14} />
            {t('رحلة الحالة خطوة بخطوة', 'End-to-End Case Journey', 'Parcours complet d’un cas')}
          </span>
          <h2 className="font-display mt-3 text-2xl font-extrabold sm:text-4xl">
            {t('من باب معملك وحتى عيادة الطبيب.. بكل وضوح', 'From lab intake to clinic delivery — every step accounted for', 'De la porte du laboratoire au cabinet du dentiste')}
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
          {/* Interactive Stepper List */}
          <div className="space-y-2.5">
            {JOURNEY_STEPS.map((step, idx) => {
              const active = idx === activeJourney
              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => setActiveJourney(idx)}
                  className="bento-card flex w-full cursor-pointer items-start gap-3.5 p-4 text-start transition"
                  style={{
                    borderColor: active ? '#03AB96' : 'var(--border-hairline)',
                    background: active ? 'var(--bg-surface-solid)' : 'var(--bg-surface-1)',
                    boxShadow: active ? '0 14px 32px -12px rgba(3, 171, 150, 0.28)' : undefined,
                  }}
                >
                  <span
                    className="font-mono-code flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold transition"
                    style={{
                      borderColor: active ? 'var(--brand-emerald-ink)' : 'var(--border-strong)',
                      background: active ? 'var(--brand-emerald-ink)' : 'var(--bg-surface-2)',
                      color: active ? '#ffffff' : 'var(--ink-primary)',
                    }}
                  >
                    {step.num}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-extrabold" style={{ color: active ? 'var(--brand-emerald-ink)' : 'var(--ink-muted)' }}>
                      {tr3(step.stageBadge, lang)}
                    </span>
                    <h3 className="mt-0.5 text-sm font-extrabold leading-snug">{tr3(step.title, lang)}</h3>
                    {active && (
                      <p className="mt-1.5 text-xs leading-6 lg:hidden" style={{ color: 'var(--ink-secondary)' }}>
                        {tr3(step.desc, lang)}
                      </p>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Sticky Detail Showcase Card */}
          <div className="bento-hero sticky top-24 overflow-hidden rounded-3xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-full bg-[#03AB96]/25 px-3 py-1 text-xs font-extrabold text-[#8CEAE0]">
                {currentStep.num} · {tr3(currentStep.stageBadge, lang)}
              </span>
              <BrandMark size={34} variant="dark" />
            </div>

            <h3 className="font-display mt-4 text-xl font-extrabold leading-snug text-white sm:text-2xl">
              {tr3(currentStep.title, lang)}
            </h3>
            <p className="mt-3 text-sm leading-7 text-white/80">
              {tr3(currentStep.desc, lang)}
            </p>

            <ul className="mt-6 space-y-3">
              {currentStep.bullets.map((b) => (
                <li key={b.en} className="flex items-start gap-2.5 text-xs font-semibold text-white/90 sm:text-sm">
                  <CheckCircle weight="fill" size={18} className="mt-0.5 shrink-0 text-[#08C4B4]" />
                  <span>{tr3(b, lang)}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/6 px-4 py-3">
              <span className="text-xs font-bold text-[#9FD0D3]">{tr3(currentStep.highlightMetric, lang)}</span>
              <button
                type="button"
                onClick={() => setActiveJourney((activeJourney + 1) % JOURNEY_STEPS.length)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/14 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/22"
              >
                <span>{t('المرحلة التالية', 'Next step', 'Étape suivante')}</span>
                <ForwardArrow weight="bold" size={13} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ======================== DOCTOR PORTAL SPOTLIGHT ======================== */}
      <section id="doctor-portal" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
        <div className="bento-hero relative overflow-hidden rounded-[30px] p-6 sm:p-10 lg:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -end-24 -top-24 h-80 w-80 rounded-full opacity-35 blur-3xl"
            style={{ background: 'radial-gradient(circle, #03AB96 0%, transparent 70%)' }}
          />

          <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Left Copy */}
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#03AB96]/20 px-3.5 py-1 text-xs font-extrabold text-[#8CEAE0]">
                <DeviceMobile weight="duotone" size={15} />
                {t('تجربة استثنائية لأطبائك', 'The Doctor Portal Experience', 'Expérience Portail Dentiste')}
              </span>
              <h2 className="font-display mt-4 text-2xl font-extrabold leading-tight text-white sm:text-4xl">
                {t('رابط واحد خاص بكل طبيب. بدون باسورد ولا تحميل.', 'One private link per doctor. Zero logins. Zero friction.', 'Un lien privé par dentiste. Sans mot de passe.')}
              </h2>
              <p className="mt-4 text-sm leading-7 text-white/75 sm:text-base">
                {t(
                  'امنح عياداتك تجربة رقمية فاخرة تحمل اسم وشعار معملك. يفتح الطبيب الرابط من موبايله لمتابعة حالاته، مراجعة التصميمات 3D، اعتمادها أو طلب تعديلها، والتواصل المباشر مع المعمل.',
                  'Give every clinic a mobile-first portal branded with your lab’s logo. Doctors track production timelines, approve or revise 3D designs, and message your lab—while internal lab notes stay 100% private.',
                  'Offrez à chaque clinique un portail mobile à l’image de votre laboratoire : suivi en direct, validation 3D et messagerie sécurisée.',
                )}
              </p>

              <ul className="mt-6 space-y-2.5 text-sm text-white/90">
                {[
                  t('إنشاء رابط آمن قابل للإلغاء وتحديد الصلاحية لكل طبيب', 'Unique revocable & expiring secure link per doctor', 'Lien unique révocable avec date d’expiration'),
                  t('7 مؤشرات KPI فورية: الجديدة، قيد التصنيع، المتأخرة، بانتظار الموافقة، الجاهزة', '7 live KPI buckets: New, In Production, Overdue, Awaiting Approval, Ready', '7 indicateurs en temps réel sur toutes les commandes'),
                  t('8 مفاتيح خصوصية للتحكم في إظهار اسم المريض أو السماح بتحميل الملفات', '8 server-enforced privacy settings (patient masking, downloads, approvals)', '8 réglages serveur de confidentialité'),
                  t('فصل كامل 100% بين محادثات الطبيب والملاحظات الداخلية للمعمل', 'Strict separation between Doctor Chat and Internal Lab Notes', 'Séparation stricte entre chat dentiste et notes internes'),
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check weight="bold" size={17} className="mt-0.5 shrink-0 text-[#08C4B4]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-7 inline-flex items-center gap-2.5 rounded-2xl border border-[#25D366]/35 bg-[#25D366]/14 px-4 py-2.5 text-xs font-bold text-[#A7F3D0]">
                <WhatsappLogo weight="fill" size={20} className="text-[#4ADE80]" />
                <span>
                  {t(
                    'موظف الاستقبال يشارك الرابط للطبيب على واتساب بضغطة واحدة',
                    'Your staff sends the doctor’s portal link on WhatsApp in one tap',
                    'Envoyez le lien au praticien sur WhatsApp en un seul clic',
                  )}
                </span>
              </div>
            </div>

            {/* Right Dual Overlapping Mobile Phone Mockups */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Phone 1: Doctor Dashboard */}
              <div className="rounded-[28px] border border-white/15 bg-[#0F161D]/90 p-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <BrandMark size={28} variant="dark" />
                    <div className="text-start">
                      <p className="text-xs font-extrabold text-white">{t('معمل النيل', 'Nile Lab', 'Labo du Nil')}</p>
                      <p className="text-[11px] text-[#9FD0D3]">{t('أهلاً د. سارة عادل', 'Hello Dr. Sara Adel', 'Bonjour Dre Sara')}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#03AB96]/25 px-2 py-0.5 text-[11px] font-bold text-[#8CEAE0]">
                    Mobile-First
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white/6 p-2.5 text-start">
                    <p className="text-[11px] text-white/60">{t('بانتظار موافقتك', 'Need Approval', 'À valider')}</p>
                    <p className="font-num mt-0.5 text-lg font-extrabold text-[#FBBF24]">2</p>
                  </div>
                  <div className="rounded-xl bg-white/6 p-2.5 text-start">
                    <p className="text-[11px] text-white/60">{t('قيد التصنيع', 'In Lab', 'En cours')}</p>
                    <p className="font-num mt-0.5 text-lg font-extrabold text-[#08C4B4]">9</p>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {[
                    { id: 'CS-26-0415', desc: t('إيماكس فينير · #21-#23', 'Emax Veneer · #21-#23', 'Facette E.max'), status: t('مراجعة التصميم', 'Review Design', 'Révision'), color: '#FBBF24' },
                    { id: 'CS-26-0402', desc: t('زيركونيا كراون · #14', 'Zirconia Crown · #14', 'Couronne Zircone'), status: t('جاهز للتسليم', 'Ready', 'Prêt'), color: '#4ADE80' },
                  ].map((item) => (
                    <div key={item.id} className="rounded-xl border border-white/10 bg-white/4 p-2.5 text-start">
                      <div className="flex items-center justify-between text-[11px]">
                        <span dir="ltr" className="font-mono-code font-bold text-[#9FD0D3]">{item.id}</span>
                        <span className="font-bold" style={{ color: item.color }}>{item.status}</span>
                      </div>
                      <p className="mt-1 text-[11px] font-semibold text-white/85">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Phone 2: Design Approval & Direct Chat */}
              <div className="rounded-[28px] border border-[#03AB96]/35 bg-[#121C25]/95 p-4 shadow-2xl sm:translate-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="text-xs font-extrabold text-white">{t('مراجعة التصميم V2', 'Design Review V2', 'Design V2')}</span>
                  <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                    STL 3D
                  </span>
                </div>

                <div className="mt-3 rounded-2xl border border-white/10 bg-gradient-to-br from-[#03AB96]/25 to-[#112B47]/50 p-4 text-center">
                  <BrandMark size={54} variant="dark" className="mx-auto" />
                  <p className="mt-2 text-[11px] font-bold text-white">
                    {t('سن #21 – #23 · لون A1', 'Teeth #21–#23 · Shade A1', 'Dents #21–#23 · A1')}
                  </p>
                  <p className="text-[11px] text-white/65">{t('معاينة تفاعلية ثلاثية الأبعاد', 'Interactive 3D Preview', 'Aperçu 3D interactif')}</p>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="flex items-center justify-center gap-1 rounded-xl bg-[var(--brand-emerald-ink)] py-2 text-[11px] font-extrabold text-white">
                    <CheckCircle weight="bold" size={14} />
                    <span>{t('اعتماد', 'Approve', 'Valider')}</span>
                  </div>
                  <div className="flex items-center justify-center gap-1 rounded-xl bg-[#FF5722]/25 py-2 text-[11px] font-extrabold text-[#FF8A65]">
                    <ChatCircleDots weight="bold" size={14} />
                    <span>{t('طلب تعديل', 'Revise', 'Réviser')}</span>
                  </div>
                </div>

                <div className="mt-3 rounded-xl bg-white/6 p-2.5 text-start text-[11px] text-white/75">
                  <span className="font-bold text-[#8CEAE0]">{t('المصمم:', 'Designer:', 'Designer :')}</span>{' '}
                  {t('تم تعديل حواف الـ Margin كما طلبت يا دكتور.', 'Margins adjusted as requested, Doctor.', 'Marges ajustées selon votre retour.')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ======================== 3 PILLARS: FULL ERP VS TRACKER ======================== */}
      <section id="erp-pillars" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold"
            style={{ background: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
          >
            <ChartLineUp weight="duotone" size={14} />
            {t('لماذا دنت تاج؟', 'Why Denttag?', 'Pourquoi Denttag ?')}
          </span>
          <h2 className="font-display mt-3 text-2xl font-extrabold sm:text-4xl">
            {t('ليس مجرد أداة تتبع حالات — بل نظام ERP مالي وإنتاجي متكامل', 'Not just a case tracker — a complete Production + Financial ERP', 'Bien plus qu’un suivi — un ERP complet de production et finance')}
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              icon: FlowArrow,
              accent: 'var(--brand-emerald-ink)',
              tint: 'var(--bg-teal-tint)',
              title: t('1. الإنتاج والـ CAD/CAM', '1. Production & CAD/CAM', '1. Production & CAD/CAM'),
              points: [
                t('مسارات إنتاج وأقسام قابلة للتخصيص 100%', '100% custom departments & workflows', 'Départements et workflows personnalisables'),
                t('معاينة 3D STL وموافقات الطبيب وإصدارات التصميم', '3D STL preview, approvals & version history', 'Aperçu 3D STL, validations et versions'),
                t('التصنيع الخارجي بـ 13 حالة + Partial Remake', '13-stage outsourcing + tooth-level remakes', 'Sous-traitance + reprises par dent'),
              ],
            },
            {
              icon: Coins,
              accent: '#15803D',
              tint: 'var(--semantic-success-bg)',
              title: t('2. الحسابات والفواتير والرواتب', '2. Full Accounting & Payroll', '2. Comptabilité & Paie'),
              points: [
                t('فواتير مفردة ومجمعة بشعار وهوية معملك', 'Single & consolidated lab-branded invoices', 'Factures unitaires et groupées personnalisées'),
                t('قيود محاسبية مزدوجة وكشوف حساب الأطباء والموردين', 'Double-entry ledger & doctor/supplier statements', 'Grand livre double entrée et relevés'),
                t('حساب تلقائي لعمولات الفنيين + قفل مالي PIN', 'Automated tech commissions + PIN finance lock', 'Commissions automatiques + verrou PIN'),
              ],
            },
            {
              icon: Package,
              accent: 'var(--accent-coral-ink)',
              tint: 'var(--bg-coral-tint)',
              title: t('3. المخزون وبلوكات الخراطة', '3. Inventory & Milling Blocks', '3. Stock & Blocs d’usinage'),
              points: [
                t('تتبع استهلاك بلوكات الزيركونيا والإيماكس لكل حالة', 'Track zirconia & Emax block usage per case', 'Suivi de consommation des blocs par cas'),
                t('فواتير مشتريات الموردين وتكلفة الخامات الفعلية', 'Supplier purchases & real material costing', 'Achats fournisseurs et coûts réels'),
                t('تنبيهات تلقائية قبل نفاد أي خامة أساسية', 'Automatic low-stock & reorder alerts', 'Alertes automatiques de stock bas'),
              ],
            },
          ].map((col) => {
            const Icon = col.icon
            return (
              <div key={col.title} className="bento-card bento-card-interactive p-6">
                <span className="icon-badge mb-4 h-12 w-12" style={{ background: col.tint, color: col.accent }}>
                  <Icon weight="duotone" size={26} />
                </span>
                <h3 className="text-base font-extrabold">{col.title}</h3>
                <ul className="mt-4 space-y-2.5 text-xs leading-6 sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
                  {col.points.map((p) => (
                    <li key={p} className="flex items-start gap-2">
                      <CheckCircle weight="fill" size={16} className="mt-1 shrink-0" style={{ color: col.accent }} />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </section>

      {/* ======================== GETTING STARTED IN 4 STEPS ======================== */}
      <section className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 sm:py-16">
        <div className="bento-card p-6 sm:p-10">
          <div className="text-center">
            <h2 className="font-display text-2xl font-extrabold sm:text-3xl">
              {t('من التسجيل لأول حالة في 4 خطوات بسيطة', 'From sign-up to your first live case in 4 steps', 'De l’inscription à votre premier cas en 4 étapes')}
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '1',
                title: t('سجّل معملك', 'Register your lab', 'Inscrivez votre labo'),
                desc: t('أنشئ حساب معملك واحصل على شهر تجريبي مجاني بالكامل.', 'Create your workspace and unlock a full 30-day free trial.', 'Créez votre espace et démarrez l’essai de 30 jours.'),
              },
              {
                num: '2',
                title: t('اضبط أقسامك ومساراتك', 'Configure workflows', 'Configurez vos workflows'),
                desc: t('ابدأ بالقوالب الجاهزة أو خصص أقسامك وخدماتك وصلاحيات فريقك.', 'Use ready-made lab templates or drag-and-drop your custom stages.', 'Utilisez nos modèles prêts ou personnalisez vos étapes.'),
              },
              {
                num: '3',
                title: t('استورد أطباءك', 'Import your doctors', 'Importez vos dentistes'),
                desc: t('ارفع ملف Excel / CSV بالعربي أو الإنجليزي عبر معالج الاستيراد الذكي.', 'Upload your Excel / Google Sheets CSV with UTF-8 Arabic & English support.', 'Importez votre fichier CSV UTF-8 en quelques secondes.'),
                tags: ['CSV', 'Excel', 'UTF-8'],
              },
              {
                num: '4',
                title: t('استلم حالاتك وانطلق', 'Receive cases & scale', 'Lancez la production'),
                desc: t('اطبع باركود العلبة وشارك رابط بوابة الطبيب على واتساب فوراً.', 'Print QR tickets, assign technicians, and share doctor links on WhatsApp.', 'Imprimez les étiquettes QR et partagez les liens WhatsApp.'),
              },
            ].map((s) => (
              <div
                key={s.num}
                className="rounded-2xl border p-4"
                style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}
              >
                <span className="font-mono-code inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-emerald-ink)] text-sm font-extrabold text-white">
                  {s.num}
                </span>
                <h3 className="mt-3 text-sm font-extrabold">{s.title}</h3>
                <p className="mt-1.5 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
                  {s.desc}
                </p>
                {'tags' in s && s.tags && (
                  <div className="mt-3 flex flex-wrap gap-1.5" dir="ltr">
                    {s.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border px-2 py-0.5 text-[11px] font-bold"
                        style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-solid)', color: 'var(--brand-teal-ink)' }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ======================== SECURITY & DATA OWNERSHIP ======================== */}
      <section id="security" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold"
              style={{ background: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
            >
              <ShieldCheck weight="duotone" size={15} />
              {t('الأمان وملكية البيانات', 'Security & Data Ownership', 'Sécurité & Propriété')}
            </span>
            <h2 className="font-display mt-3 text-2xl font-extrabold sm:text-3xl">
              {t('بياناتك ملكك 100% — معزولة ومحمية وتقدر تاخدها في أي وقت', 'Your lab data belongs to you — strictly isolated & portable anytime', 'Vos données vous appartiennent — isolées et exportables')}
            </h2>
            <p className="mt-3 text-sm leading-7" style={{ color: 'var(--ink-secondary)' }}>
              {t(
                'صُمم دنت تاج ليلبي أعلى معايير حماية البيانات الصحية وفق قانون حماية البيانات الشخصية المصري (151/2020) بدون أي قيود أو احتكار لبياناتك.',
                'Engineered with strict multi-tenant isolation, RBAC, audit logging, and PDPL 151/2020 compliance—with zero vendor lock-in.',
                'Conçu avec isolation multi-locataire stricte, RBAC, journal d’audit et portabilité totale sans verrouillage.',
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="bento-card p-5">
              <Database weight="duotone" size={26} style={{ color: 'var(--brand-emerald-ink)' }} />
              <h3 className="mt-3 text-sm font-extrabold">{t('عزل تام بين المعامل', 'Strict Multi-Tenant Isolation', 'Isolation stricte')}</h3>
              <p className="mt-1.5 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
                {t('فلاتر إلزامية على مستوى قاعدة البيانات تمنع أي معمل من الوصول لبيانات معمل آخر.', 'Mandatory tenant filters at the database layer guarantee zero cross-lab visibility.', 'Filtres obligatoires en base garantissant zéro fuite entre laboratoires.')}
              </p>
            </div>

            <div className="bento-card p-5">
              <LockKey weight="duotone" size={26} style={{ color: 'var(--accent-coral)' }} />
              <h3 className="mt-3 text-sm font-extrabold">{t('صلاحيات دقيقة وسجل رقابة', 'Granular RBAC & Audit Trail', 'RBAC & Journal d’audit')}</h3>
              <p className="mt-1.5 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
                {t('تحكم كامل فيما يراه كل فني وموظف وطبيب ومورد، مع إمكانية إلغاء أي رابط فوراً.', 'Control what every technician, doctor, and vendor sees—with instant link revocation.', 'Contrôlez chaque rôle et révoquez tout lien instantanément.')}
              </p>
            </div>

            <div className="bento-card flex flex-wrap items-center justify-between gap-4 p-5 sm:col-span-2">
              <div className="max-w-lg">
                <div className="flex items-center gap-2">
                  <UploadSimple weight="duotone" size={22} style={{ color: 'var(--brand-emerald-ink)' }} />
                  <h3 className="text-sm font-extrabold">
                    {t('نزّل نسخة كاملة من بيانات معملك ومرفقاتك بضغطة زر', 'Download a full backup of your lab & attachments anytime', 'Téléchargez une sauvegarde complète à tout moment')}
                  </h3>
                </div>
                <p className="mt-1 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
                  {t('ملف ZIP منظم يشمل كل الحالات والأطباء والفواتير والملفات ثلاثية الأبعاد مع Manifest واضح وبدون أي أسرار.', 'Structured ZIP archive containing all cases, doctors, invoices, and 3D attachments with zero lock-in.', 'Archive ZIP structurée contenant tous vos cas, dentistes, factures et fichiers 3D.')}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" dir="ltr">
                {['ZIP', 'CSV', 'XLSX', 'JSON'].map((fmt) => (
                  <span
                    key={fmt}
                    className="font-mono-code rounded-xl border px-3 py-1.5 text-xs font-extrabold"
                    style={{ borderColor: 'var(--border-hover)', background: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
                  >
                    {fmt}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ======================== TRANSPARENT PRICING ======================== */}
      <section id="pricing" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold text-white"
            style={{ background: 'var(--accent-coral)' }}
          >
            <Sparkle weight="fill" size={13} />
            {t('خصم 25% + شهور مجانية + شهر تجريبي مجاناً', '25% OFF + Bonus Free Months + 30-Day Free Trial', '-25 % + Mois offerts + Essai 30 jours')}
          </span>
          <h2 className="font-display mt-3 text-2xl font-extrabold sm:text-4xl">
            {t('باقات شفافة تشمل كل المميزات بدون تكاليف مخفية', 'Transparent plans — every ERP feature included', 'Tarifs transparents — toutes les fonctionnalités incluses')}
          </h2>
          <p className="mt-2 text-sm" style={{ color: 'var(--ink-secondary)' }}>
            {t('جرّب النظام بالكامل مجاناً لمدة 30 يوماً قبل الدفع. بدون تجديد تلقائي مفاجئ، ومع ضمان استرداد 7 أيام.', 'Try every module free for 30 days before paying. Online payment via Paymob, zero auto-renewal surprises, 7-day money-back guarantee.', 'Testez tout gratuitement pendant 30 jours. Paiement Paymob, sans renouvellement surprise, garantie 7 jours.')}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {PRICING_PLANS.map((plan) => (
            <div
              key={plan.id}
              className={`relative flex flex-col justify-between rounded-[26px] p-6 sm:p-7 ${plan.highlight ? 'bento-hero' : 'bento-card bento-card-interactive'}`}
            >
              {plan.badge && (
                <span className="absolute -top-3.5 start-6 rounded-full bg-[#BF360C] px-3.5 py-1 text-[11px] font-extrabold text-white shadow-md">
                  {tr3(plan.badge, lang)}
                </span>
              )}

              <div>
                <h3 className={`font-display text-lg font-extrabold ${plan.highlight ? 'text-white' : ''}`}>
                  {tr3(plan.name, lang)}
                </h3>
                <p
                  className="mt-1 text-xs font-bold"
                  style={{ color: plan.highlight ? '#8CEAE0' : 'var(--brand-emerald-ink)' }}
                >
                  {tr3(plan.bonus, lang)}
                </p>

                <div className="mt-5 flex items-baseline gap-2.5">
                  <span className={`font-num text-3xl font-extrabold sm:text-4xl ${plan.highlight ? 'text-white' : ''}`}>
                    {fmtEgp(plan.price)}
                  </span>
                  <span className={`text-sm font-bold ${plan.highlight ? 'text-white/75' : ''}`} style={!plan.highlight ? { color: 'var(--ink-secondary)' } : undefined}>
                    {t('ج.م', 'EGP', 'EGP')}
                  </span>
                  <span className={`font-num text-sm line-through ${plan.highlight ? 'text-white/70' : ''}`} style={!plan.highlight ? { color: 'var(--ink-muted)' } : undefined}>
                    {fmtEgp(plan.oldPrice)}
                  </span>
                </div>

                <p className={`mt-1 text-xs font-semibold ${plan.highlight ? 'text-white/70' : ''}`} style={!plan.highlight ? { color: 'var(--ink-muted)' } : undefined}>
                  {tr3(plan.totalMonthsLabel, lang)}
                </p>

                <ul className="mt-6 space-y-2.5 border-t pt-5 text-xs" style={{ borderColor: plan.highlight ? 'rgba(255,255,255,0.14)' : 'var(--border-hairline)' }}>
                  {ALL_PLAN_INCLUDES.map((feat) => (
                    <li key={feat.en} className={`flex items-start gap-2 ${plan.highlight ? 'text-white/90' : ''}`} style={!plan.highlight ? { color: 'var(--ink-secondary)' } : undefined}>
                      <CheckCircle weight="fill" size={16} className="mt-0.5 shrink-0 text-[#08C4B4]" />
                      <span>{tr3(feat, lang)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => navigatePublic('/signup')}
                className={`mt-7 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold transition ${
                  plan.highlight ? 'btn-coral' : 'btn-surface hover:border-[#03AB96]'
                }`}
              >
                <span>{t('ابدأ الشهر التجريبي المجاني', 'Start 30-Day Free Trial', 'Démarrer l’essai gratuit')}</span>
                <ForwardArrow weight="bold" size={15} />
              </button>
            </div>
          ))}
        </div>

        <p className="mt-6 text-center text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
          {t(
            'الدفع أونلاين بأمان تام عبر بوابة Paymob المرخصة (Visa / Mastercard / محافظ إلكترونية).',
            'Secure online checkout via licensed Paymob gateway (Visa / Mastercard / Mobile Wallets).',
            'Paiement sécurisé en ligne via Paymob (Visa / Mastercard / portefeuilles mobiles).',
          )}
        </p>
      </section>

      {/* ======================== LIVE DEMO & LEAD CAPTURE FORM ======================== */}
      <section id="demo-contact" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
        <div className="bento-card grid grid-cols-1 gap-8 p-6 sm:p-10 lg:grid-cols-[0.9fr_1.1fr]">
          {/* Left Consultation Info */}
          <div className="flex flex-col justify-between space-y-6">
            <div>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold"
                style={{ background: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
              >
                <WhatsappLogo weight="fill" size={14} className="text-[#16A34A]" />
                {t('تواصل مباشر وعرض توضيحي مجاني', 'Free Live Lab Consultation', 'Démo en direct gratuite')}
              </span>
              <h2 className="font-display mt-3 text-2xl font-extrabold sm:text-3xl">
                {t('عايز تشوف النظام شغال على حالات معملك؟', 'Want to see Denttag live on your lab’s workflow?', 'Envie de voir Denttag sur vos cas réels ?')}
              </h2>
              <p className="mt-2.5 text-sm leading-7" style={{ color: 'var(--ink-secondary)' }}>
                {t(
                  'سجّل بياناتك وسيتواصل معك فريق دنت تاج خلال ساعات لعمل عرض توضيحي مباشر ومساعدتك في نقل بيانات الأطباء وضبط الأقسام مجاناً.',
                  'Leave your details and our team will walk you through a live demo, configure your departments, and help import your doctor list free of charge.',
                  'Laissez vos coordonnées : notre équipe organise une démonstration personnalisée et vous aide à démarrer.',
                )}
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  icon: WhatsappLogo,
                  color: '#16A34A',
                  label: t('واتساب مباشر (أسرع رد)', 'WhatsApp Direct (Fastest)', 'WhatsApp Direct'),
                  value: SUPPORT_PHONE,
                  href: `https://wa.me/${WHATSAPP_NUMBER}?text=${whatsappText}`,
                  ltr: true,
                },
                {
                  icon: Phone,
                  color: 'var(--brand-emerald-ink)',
                  label: t('اتصال هاتفي', 'Phone Call', 'Téléphone'),
                  value: SUPPORT_PHONE,
                  href: `tel:${SUPPORT_PHONE_INTL}`,
                  ltr: true,
                },
                {
                  icon: EnvelopeSimple,
                  color: 'var(--brand-emerald-ink)',
                  label: t('البريد الإلكتروني', 'Email', 'E-mail'),
                  value: SUPPORT_EMAIL,
                  href: `mailto:${SUPPORT_EMAIL}`,
                  ltr: true,
                },
                {
                  icon: MapPin,
                  color: 'var(--accent-coral)',
                  label: t('المقر', 'Office', 'Bureau'),
                  value: OFFICE_ADDRESS[lang],
                  href: OFFICE_MAP_URL,
                  ltr: false,
                },
              ].map((c) => {
                const Icon = c.icon
                return (
                  <a
                    key={c.label}
                    href={c.href}
                    target={c.href.startsWith('http') ? '_blank' : undefined}
                    rel={c.href.startsWith('http') ? 'noopener' : undefined}
                    className="flex items-center gap-3 rounded-2xl border p-3.5 transition hover:-translate-y-0.5 hover:border-[#03AB96]"
                    style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}
                  >
                    <Icon weight="duotone" size={22} style={{ color: c.color }} className="shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>{c.label}</p>
                      <p className="truncate text-xs font-extrabold sm:text-sm" dir={c.ltr ? 'ltr' : undefined}>{c.value}</p>
                    </div>
                  </a>
                )
              })}
            </div>
          </div>

          {/* Right Form Wired to POST /api/v1/public/contact */}
          <div
            className="rounded-3xl border p-5 sm:p-7"
            style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-solid)' }}
          >
            {contactStatus === 'sent' ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 py-12 text-center">
                <CheckCircle weight="duotone" size={56} className="text-[var(--brand-emerald-ink)]" />
                <h3 className="font-display text-xl font-extrabold">
                  {t('وصلنا طلبك بنجاح!', 'Request Received!', 'Demande bien reçue !')}
                </h3>
                <p className="max-w-sm text-sm" style={{ color: 'var(--ink-secondary)' }}>
                  {t('شكراً لتواصلك مع دنت تاج — فريقنا سيتواصل معك في أقرب وقت لترتيب العرض التوضيحي.', 'Thanks for reaching out to Denttag—our team will contact you shortly to schedule your live walkthrough.', 'Merci ! Notre équipe vous contactera très rapidement.')}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigatePublic('/signup')}
                    className="btn-coral cursor-pointer rounded-xl px-5 py-2.5 text-xs font-bold"
                  >
                    {t('أو ابدأ حسابك التجريبي الآن', 'Or start your free trial now', 'Ou démarrer l’essai maintenant')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setContactStatus('idle')}
                    className="btn-surface cursor-pointer rounded-xl px-4 py-2.5 text-xs font-bold"
                  >
                    {t('إرسال طلب آخر', 'Send another request', 'Nouvelle demande')}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleDemoSubmit} noValidate className="space-y-3.5">
                <h3 className="font-display text-lg font-extrabold">
                  {t('اطلب عرضاً توضيحياً أو استشارة مجانية', 'Request a Free Demo or Consultation', 'Demander une démonstration gratuite')}
                </h3>

                {/* Quick Topic Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    t('عرض توضيحي مباشر لمعمل', 'Live Lab Demo', 'Démo en direct'),
                    t('الاستفسار عن الباقات', 'Pricing & Plans', 'Tarifs & Forfaits'),
                    t('نقل بيانات الأطباء من إكسيل', 'Data Migration Help', 'Migration des données'),
                  ].map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setSubject(topic)}
                      className="cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition"
                      style={{
                        borderColor: subject === topic ? '#03AB96' : 'var(--border-hairline)',
                        background: subject === topic ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                        color: subject === topic ? 'var(--brand-teal-ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      {topic}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="landing-full-name" className="mb-1 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                      {t('الاسم بالكامل *', 'Full Name *', 'Nom complet *')}
                    </label>
                    <input
                      id="landing-full-name"
                      name="name"
                      autoComplete="name"
                      className={inputCls}
                      style={inputStyle}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      maxLength={120}
                      placeholder={t('مثال: م. محمد شرف', 'e.g. Dr. Ahmed Hassan', 'ex. Dr Ahmed')}
                    />
                  </div>
                  <div>
                    <label htmlFor="landing-lab-name" className="mb-1 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                      {t('اسم المعمل', 'Dental Lab Name', 'Nom du laboratoire')}
                    </label>
                    <input
                      id="landing-lab-name"
                      name="organization"
                      autoComplete="organization"
                      className={inputCls}
                      style={inputStyle}
                      value={labName}
                      onChange={(e) => setLabName(e.target.value)}
                      maxLength={160}
                      placeholder={t('اسم معملك', 'Your lab name', 'Votre laboratoire')}
                    />
                  </div>
                  <div>
                    <label htmlFor="landing-phone" className="mb-1 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                      {t('رقم الموبايل / واتساب *', 'Mobile / WhatsApp *', 'Mobile / WhatsApp *')}
                    </label>
                    <input
                      id="landing-phone"
                      name="phone"
                      autoComplete="tel"
                      className={inputCls}
                      style={inputStyle}
                      type="tel"
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      maxLength={20}
                      placeholder="010xxxxxxxx"
                    />
                  </div>
                  <div>
                    <label htmlFor="landing-email" className="mb-1 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                      {t('البريد الإلكتروني', 'Email (optional)', 'E-mail (optionnel)')}
                    </label>
                    <input
                      id="landing-email"
                      name="email"
                      autoComplete="email"
                      className={inputCls}
                      style={inputStyle}
                      type="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      maxLength={256}
                      placeholder="owner@yourlab.com"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="landing-message" className="mb-1 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                    {t('عدد الفنيين أو تفاصيل استفسارك', 'Lab size or notes', 'Taille du labo ou message')}
                  </label>
                  <textarea
                      id="landing-message"
                      name="message"
                      autoComplete="off"
                    className={inputCls}
                    style={inputStyle}
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    maxLength={2000}
                    placeholder={t('مثال: معمل به 10 فنيين ونريد تجربة بوابة الطبيب والمحاسبة...', 'Tell us about your lab, team size, or what you want to streamline...', 'Parlez-nous de votre laboratoire...')}
                  />
                </div>

                {/* Anti-spam honeypot */}
                <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                  <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                </div>

                {contactError && (
                  <p role="alert" className="rounded-xl px-3 py-2 text-xs font-bold" style={{ background: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                    {contactError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={contactStatus === 'sending'}
                  className="btn-coral flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold disabled:opacity-60"
                >
                  <PaperPlaneTilt weight="bold" size={17} />
                  <span>
                    {contactStatus === 'sending'
                      ? t('جاري الإرسال...', 'Sending...', 'Envoi...')
                      : t('أرسل طلب العرض التوضيحي', 'Request Live Demo', 'Envoyer ma demande')}
                  </span>
                </button>

                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {t('بياناتك محمية وفق ', 'Your details are protected under our ', 'Protégé par notre ')}
                  <a
                    href={appHref(legalPath('privacy'))}
                    onClick={(e) => {
                      e.preventDefault()
                      navigatePublic(legalPath('privacy'))
                    }}
                    className="font-bold underline"
                    style={{ color: 'var(--brand-teal-ink)' }}
                  >
                    {t('سياسة الخصوصية', 'Privacy Policy', 'Politique de confidentialité')}
                  </a>
                  .
                </p>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* ======================== FAQ ACCORDION ======================== */}
      <section id="faq" className="mx-auto max-w-[920px] scroll-mt-20 px-4 py-12 sm:px-6 sm:py-16">
        <div className="text-center">
          <h2 className="font-display text-2xl font-extrabold sm:text-4xl">
            {t('الأسئلة الشائعة', 'Frequently Asked Questions', 'Questions fréquentes')}
          </h2>
          <p className="mt-2 text-sm" style={{ color: 'var(--ink-secondary)' }}>
            {t('كل ما تحتاج معرفته قبل تشغيل دنت تاج في معملك', 'Everything lab owners ask before getting started', 'Tout ce qu’il faut savoir avant de démarrer')}
          </p>
        </div>

        <div className="mt-8 space-y-2.5">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx
            return (
              <div key={item.q.en} className="bento-card overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-start"
                >
                  <span className="text-sm font-extrabold sm:text-base">{tr3(item.q, lang)}</span>
                  <CaretDown
                    weight="bold"
                    size={18}
                    className={`shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--brand-emerald-ink)' }}
                  />
                </button>
                {isOpen && (
                  <div
                    className="border-t px-5 py-4 text-xs leading-7 sm:text-sm"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
                  >
                    {tr3(item.a, lang)}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* ======================== FINAL CONVERSION CTA BANNER ======================== */}
      <section className="mx-auto max-w-[1240px] px-4 pt-6 pb-16 sm:px-6">
        <div className="bento-hero relative overflow-hidden rounded-[30px] px-6 py-12 text-center sm:px-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 start-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full opacity-40 blur-3xl rtl:translate-x-1/2"
            style={{ background: 'radial-gradient(circle, #03AB96 0%, transparent 70%)' }}
          />
          <div className="relative mx-auto max-w-2xl">
            <BrandMark size={64} variant="dark" className="mx-auto mb-4" />
            <h2 className="font-display text-2xl font-extrabold text-white sm:text-4xl">
              {t('جاهز تنقل معملك لمستوى احترافي جديد؟', 'Ready to run your dental lab from one place?', 'Prêt à faire passer votre laboratoire au niveau supérieur ?')}
            </h2>
            <p className="mt-3 text-sm leading-7 text-white/75 sm:text-base">
              {t(
                'ابدأ تجربتك المجانية لمدة 30 يوماً الآن — شاملة كل مميزات الإنتاج وبوابة الطبيب والتصميمات 3D والمحاسبة.',
                'Start your 30-day free trial today—with every production, Doctor Portal, 3D approval, and accounting module unlocked.',
                'Commencez votre essai gratuit de 30 jours dès aujourd’hui avec tous les modules inclus.',
              )}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigatePublic('/signup')}
                className="btn-coral inline-flex cursor-pointer items-center gap-2 rounded-2xl px-7 py-3.5 text-sm font-extrabold sm:text-base"
              >
                <span>{t('ابدأ تجربتك المجانية 30 يوم', 'Start 30-Day Free Trial', 'Démarrer l’essai gratuit')}</span>
                <ForwardArrow weight="bold" size={16} />
              </button>
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}?text=${whatsappText}`}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 py-3.5 text-sm font-extrabold text-white transition hover:bg-white/18 sm:text-base"
              >
                <WhatsappLogo weight="fill" size={19} className="text-[#4ADE80]" />
                <span>{t('تحدث معنا على واتساب', 'Chat on WhatsApp', 'Discuter sur WhatsApp')}</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ======================== FOOTER ======================== */}
      <div className="pb-16">
        <SiteFooter lang={lang} />
      </div>

      {/* ======================== FLOATING WHATSAPP AD CONVERSION BUTTON ======================== */}
      <a
        href={`https://wa.me/${WHATSAPP_NUMBER}?text=${whatsappText}`}
        target="_blank"
        rel="noopener"
        aria-label={t('تواصل معنا عبر واتساب', 'Chat with Denttag on WhatsApp', 'Contacter Denttag sur WhatsApp')}
        className="fixed bottom-5 end-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#15803D] px-4 py-3 text-xs font-extrabold text-white shadow-xl transition hover:-translate-y-0.5 hover:bg-[#166534]"
      >
        <WhatsappLogo weight="fill" size={20} />
        <span className="hidden sm:inline">{t('استشارة واتساب', 'WhatsApp Sales', 'WhatsApp')}</span>
      </a>
    </div>
  )
}
