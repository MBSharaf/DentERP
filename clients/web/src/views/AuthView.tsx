import {
  Buildings,
  CheckCircle,
  CubeTransparent,
  EnvelopeSimple,
  Key,
  LockKey,
  MoonStars,
  ShieldCheck,
  SignIn,
  Sparkle,
  SunHorizon,
  Translate,
  UserPlus,
} from '@phosphor-icons/react'
import { motion } from 'framer-motion'
import { lazy, Suspense, useState, type FormEvent } from 'react'
import { authedJson } from '../api/client'
import { BrandMark } from '../components/BrandMark'
import { PwaInstallBanner } from '../components/PwaInstallBanner'
import { SpotlightCard } from '../components/SpotlightCard'
import { useAuth } from '../context/AuthContext'
import type { Lang, Theme } from '../i18n/translations'

const DentalCrown3D = lazy(() => import('../components/DentalCrown3D').then((m) => ({ default: m.DentalCrown3D })))
const LegalDocsModal = lazy(() => import('../components/LegalDocsModal').then((m) => ({ default: m.LegalDocsModal })))

const SHOW_DEV_DEMO = import.meta.env.DEV || import.meta.env.VITE_DEMO_PREVIEW === 'true'
const IS_PREVIEW_MODE = import.meta.env.VITE_DEMO_PREVIEW === 'true'

interface AuthViewProps {
  lang: Lang
  theme: Theme
  onToggleLang: () => void
  onToggleTheme: () => void
}

export function AuthView({ lang, theme, onToggleLang, onToggleTheme }: AuthViewProps) {
  const { login, registerLab, expiredNotice, clearExpiredNotice } = useAuth()
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login')
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request')
  const [email, setEmail] = useState(SHOW_DEV_DEMO ? 'owner@nilelab.eg' : '')
  const [password, setPassword] = useState(SHOW_DEV_DEMO ? 'DentErp@123' : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [infoMsg, setInfoMsg] = useState<string | null>(null)
  const [legalTab, setLegalTab] = useState<'terms' | 'privacy' | null>(null)

  const [labNameAr, setLabNameAr] = useState('')
  const [labNameEn, setLabNameEn] = useState('')
  const [governorate, setGovernorate] = useState('القاهرة')
  const [city, setCity] = useState('مدينة نصر')
  const [phonePrimary, setPhonePrimary] = useState('')
  const [ownerFullName, setOwnerFullName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [acceptTerms, setAcceptTerms] = useState(false)

  // Forgot/Reset state
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotPhone, setForgotPhone] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [newResetPassword, setNewResetPassword] = useState('')

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfoMsg(null)
    setBusy(true)
    try {
      await login(email, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setBusy(false)
    }
  }

  const handleQuickDemoLogin = async (demoEmail: string) => {
    if (!SHOW_DEV_DEMO) return
    setEmail(demoEmail)
    setPassword('DentErp@123')
    setError(null)
    setBusy(true)
    try {
      await login(demoEmail, 'DentErp@123')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed')
    } finally {
      setBusy(false)
    }
  }

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!acceptTerms) {
      setError(lang === 'ar' ? 'يجب الموافقة على شروط الاستخدام وسياسة الخصوصية أولاً.' : 'Please accept the Terms & Privacy Policy first.')
      return
    }
    setBusy(true)
    try {
      await registerLab({
        labNameAr,
        labNameEn: labNameEn.trim() || labNameAr.trim(),
        governorate,
        city,
        phonePrimary,
        ownerFullName,
        ownerEmail,
        password: regPassword,
        acceptTerms: true,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setBusy(false)
    }
  }

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfoMsg(null)
    setBusy(true)
    try {
      const res = await authedJson<{ message: string }>('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail.trim(), phone: forgotPhone.trim() }),
      })
      setInfoMsg(res.message)
      setForgotStep('reset')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfoMsg(null)
    setBusy(true)
    try {
      await authedJson('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: forgotEmail.trim(),
          code: resetCode.trim(),
          newPassword: newResetPassword,
        }),
      })
      setEmail(forgotEmail.trim())
      setPassword('')
      setResetCode('')
      setNewResetPassword('')
      setMode('login')
      setInfoMsg(lang === 'ar' ? 'تم تغيير كلمة المرور بنجاح ✓ يمكنك تسجيل الدخول الآن.' : 'Password reset successful ✓ You can sign in now.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed')
    } finally {
      setBusy(false)
    }
  }

  const inputCls =
    'w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-all duration-150 hover:border-[var(--border-strong)] focus:border-[var(--brand-teal)] focus:ring-2 focus:ring-[#76ABAE]/20'

  return (
    <div className="flex min-h-screen items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[1160px]">
        <PwaInstallBanner lang={lang} />
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark size={40} />
            <div>
              <p className="font-display text-lg font-bold leading-tight">
                Dent <span style={{ color: 'var(--brand-teal)' }}>ERP</span>
              </p>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'نظام إدارة معامل الأسنان في مصر · Multi-Tenant SaaS' : 'Egyptian Dental Laboratory ERP · Multi-Tenant SaaS'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLang}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold"
            >
              <Translate weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-semibold"
            >
              {theme === 'light' ? <MoonStars weight="duotone" size={16} /> : <SunHorizon weight="duotone" size={16} className="text-[#FF7043]" />}
              <span>{theme === 'light' ? (lang === 'ar' ? 'داكن' : 'Dark') : lang === 'ar' ? 'فاتح' : 'Light'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
          {/* Left Hero Column — Order 2 on mobile so Login/Register form is immediately visible above the fold! */}
          <SpotlightCard variant="hero" className="order-2 flex flex-col justify-between p-5 sm:p-7 lg:order-1 lg:col-span-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#9FD0D3]">
                <CubeTransparent weight="duotone" size={15} />
                {lang === 'ar' ? 'معزول بالكامل لكل معمل · Multi-Tenant' : 'Strict Per-Lab Multi-Tenant Isolation'}
              </span>
              <h1 className="font-display text-xl font-bold leading-snug text-white sm:text-3xl">
                {lang === 'ar'
                  ? 'حالات معملك، فنيّينك، مخزنك، وحساباتك في مكان واحد.'
                  : 'Your dental cases, technicians, warehouse, and accounting in one workspace.'}
              </h1>
              <p className="text-xs leading-relaxed text-white/75 sm:text-sm">
                {lang === 'ar'
                  ? 'إدخال الحالات بخريطة FDI ومخطط السنترال، تذاكر A5، توزيع الحالات على الفنيين بـ Drag & Drop، المخزن وديون شركات الخامات، الفواتير المجمّعة وExcel، ومحاسبة القيد المزدوج.'
                  : 'FDI intake with central incisor diagram, A5 tickets, Drag & Drop technician dispatch, materials warehouse & supplier payables, consolidated PDF/Excel billing, and double-entry accounting.'}
              </p>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#76ABAE]/35 bg-[#76ABAE]/12 p-2.5 text-center text-[10px] sm:text-xs">
                <div>
                  <p className="text-white/70">{lang === 'ar' ? '3 شهور + شهر مجاناً' : '3 mo + 1 free'}</p>
                  <p className="font-num text-[10px] text-white/50 line-through">6,250</p>
                  <p className="font-num font-bold text-white">4,700 {lang === 'ar' ? 'ج.م' : 'EGP'}</p>
                </div>
                <div className="border-x border-white/15">
                  <p className="text-[#9FD0D3]">{lang === 'ar' ? '6 شهور + شهرين مجاناً' : '6 mo + 2 free'}</p>
                  <p className="font-num text-[10px] text-white/50 line-through">12,000</p>
                  <p className="font-num font-bold text-white">9,000 {lang === 'ar' ? 'ج.م' : 'EGP'}</p>
                </div>
                <div>
                  <p className="text-[#FFAB91]">{lang === 'ar' ? 'سنة + 3 شهور مجاناً' : '12 mo + 3 free'}</p>
                  <p className="font-num text-[10px] text-white/50 line-through">25,000</p>
                  <p className="font-num font-bold text-white">18,750 {lang === 'ar' ? 'ج.م' : 'EGP'}</p>
                </div>
              </div>
              <p className="text-[11px] font-bold text-[#9FD0D3]">
                {lang === 'ar' ? '🎁 خصم 25% على كل الباقات + شهر تجريبي مجاني (30 يوم) بعد موافقة فريق Dent ERP' : '🎁 25% off every package + a 30-day free trial once the Dent ERP team approves your lab'}
              </p>
            </div>

            {typeof window !== 'undefined' && window.innerWidth >= 1024 && (
              <div
                className="my-4 hidden h-[185px] w-full overflow-hidden rounded-2xl border border-white/10 lg:block"
                style={{
                  background:
                    'radial-gradient(65% 65% at 50% 48%, rgba(118, 171, 174, 0.24) 0%, rgba(14, 17, 21, 0.45) 100%)',
                }}
              >
                <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-white/60">3D CAD</div>}>
                  <DentalCrown3D stage={3} shadeHex="#F6F1E4" className="h-full w-full" />
                </Suspense>
              </div>
            )}

            {/* Quick Role & Multi-Tenant Demo Switcher — STRICTLY DEV-ONLY (never bundled into production UI) */}
            {SHOW_DEV_DEMO && (
              <div className="space-y-2 rounded-2xl border border-white/10 bg-black/20 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#9FD0D3]">
                <ShieldCheck weight="duotone" size={16} />
                {lang === 'ar' ? 'دخول سريع لتجربة المعامل والصلاحيات:' : '1-Click Multi-Tenant & Role Demo Accounts:'}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickDemoLogin('owner@nilelab.eg')}
                  className="flex cursor-pointer flex-col rounded-xl border border-white/15 bg-white/8 p-2 text-start transition hover:-translate-y-0.5 hover:border-[#76ABAE] hover:bg-white/14 disabled:opacity-50"
                >
                  <span className="text-xs font-bold text-white">
                    {lang === 'ar' ? 'معمل النيل الرقمي (مدير)' : 'Nile Digital Lab (Owner)'}
                  </span>
                  <span dir="ltr" className="font-mono-code text-[10px] text-white/65">owner@nilelab.eg</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickDemoLogin('owner@cairolab.eg')}
                  className="flex cursor-pointer flex-col rounded-xl border border-white/15 bg-white/8 p-2 text-start transition hover:-translate-y-0.5 hover:border-[#FF5722] hover:bg-white/14 disabled:opacity-50"
                >
                  <span className="text-xs font-bold text-white">
                    {lang === 'ar' ? 'معمل القاهرة الدقيق (Lab 2)' : 'Cairo Precision Lab (Lab 2)'}
                  </span>
                  <span dir="ltr" className="font-mono-code text-[10px] text-white/65">owner@cairolab.eg</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickDemoLogin('supervisor@nilelab.eg')}
                  className="flex cursor-pointer flex-col rounded-xl border border-white/15 bg-white/8 p-2 text-start transition hover:-translate-y-0.5 hover:border-[#76ABAE] hover:bg-white/14 disabled:opacity-50"
                >
                  <span className="text-xs font-bold text-[#9FD0D3]">
                    {lang === 'ar' ? 'مسئول توزيع الحالات (Supervisor)' : 'Dispatch Supervisor'}
                  </span>
                  <span dir="ltr" className="font-mono-code text-[10px] text-white/65">supervisor@nilelab.eg</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickDemoLogin('porcelain@nilelab.eg')}
                  className="flex cursor-pointer flex-col rounded-xl border border-white/15 bg-white/8 p-2 text-start transition hover:-translate-y-0.5 hover:border-[#FF8A65] hover:bg-white/14 disabled:opacity-50"
                >
                  <span className="text-xs font-bold text-[#FFAB91]">
                    {lang === 'ar' ? 'فني بورسلين (حالاته فقط)' : 'Porcelain Tech (Scoped)'}
                  </span>
                  <span dir="ltr" className="font-mono-code text-[10px] text-white/65">porcelain@nilelab.eg</span>
                </button>
              </div>
              <div className="space-y-1.5 border-t border-white/10 pt-2">
                <p className="text-[10px] font-bold text-[#9FD0D3]">
                  {lang === 'ar' ? 'مركز إدارة المنصة (صاحب المشروع + حساب الأدمن الموحد):' : 'Platform Control Center (CEO & Unified Admin):'}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { email: 'admin@denterp.eg', ar: 'صاحب المشروع (CEO)', en: 'CEO (Full Control)', accent: '#FF8A65' },
                    { email: 'ops@denterp.eg', ar: 'أدمن المنصة (الإدارة والتحصيل والدعم)', en: 'Platform Admin (Unified)', accent: '#9FD0D3' },
                  ].map((acct) => (
                    <button
                      key={acct.email}
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setEmail(acct.email)
                        setPassword('Admin@12345')
                        setError(null)
                        setBusy(true)
                        try {
                          await login(acct.email, 'Admin@12345')
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Platform login failed')
                        } finally {
                          setBusy(false)
                        }
                      }}
                      className="flex cursor-pointer flex-col rounded-xl border border-[#76ABAE]/30 bg-[#76ABAE]/10 px-2.5 py-2 text-start transition hover:bg-[#76ABAE]/20 disabled:opacity-50"
                    >
                      <span className="text-[11px] font-bold" style={{ color: acct.accent }}>
                        {lang === 'ar' ? acct.ar : acct.en}
                      </span>
                      <span dir="ltr" className="font-mono-code text-[9px] text-white/70">{acct.email}</span>
                    </button>
                  ))}
                </div>
              </div>
              </div>
            )}
          </SpotlightCard>

          {/* Right Auth Form Column — Order 1 on mobile so Login is instant above the fold! */}
          <SpotlightCard interactive={false} className="order-1 flex flex-col justify-between p-5 sm:p-8 lg:order-2 lg:col-span-6">
            <div>
              {expiredNotice && (
                <div
                  className="mb-4 flex items-start justify-between gap-2 rounded-2xl border p-3.5 text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--bg-coral-tint)',
                    borderColor: 'var(--accent-coral)',
                    color: 'var(--accent-coral-ink)',
                  }}
                >
                  <span>{expiredNotice}</span>
                  <button type="button" onClick={clearExpiredNotice} className="shrink-0 cursor-pointer underline text-[10px]">
                    {lang === 'ar' ? 'إغلاق' : 'Close'}
                  </button>
                </div>
              )}
              <div
                className="mb-6 grid grid-cols-2 rounded-2xl border p-1"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMode('login')
                    setError(null)
                  }}
                  className="relative flex cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition"
                  style={{ color: mode === 'login' ? 'var(--nav-active-fg)' : 'var(--ink-muted)' }}
                >
                  {mode === 'login' && (
                    <motion.span
                      layoutId="authTabPill"
                      className="absolute inset-0 rounded-xl"
                      style={{ background: 'var(--nav-active-bg)', boxShadow: 'var(--nav-active-shadow)' }}
                    />
                  )}
                  <SignIn weight="duotone" size={16} className="relative z-10" />
                  <span className="relative z-10">{lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register')
                    setError(null)
                  }}
                  className="relative flex cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition"
                  style={{ color: mode === 'register' ? 'var(--nav-active-fg)' : 'var(--ink-muted)' }}
                >
                  {mode === 'register' && (
                    <motion.span
                      layoutId="authTabPill"
                      className="absolute inset-0 rounded-xl"
                      style={{ background: 'var(--nav-active-bg)', boxShadow: 'var(--nav-active-shadow)' }}
                    />
                  )}
                  <UserPlus weight="duotone" size={16} className="relative z-10" />
                  <span className="relative z-10">{lang === 'ar' ? 'تسجيل معمل جديد' : 'Register New Lab'}</span>
                </button>
              </div>

              {infoMsg && (
                <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle weight="bold" size={16} className="shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {error && (
                <div
                  className="mb-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-coral-tint)',
                    borderColor: 'var(--accent-coral)',
                    color: 'var(--accent-coral-ink)',
                  }}
                >
                  {error}
                </div>
              )}

              {mode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold">
                      {lang === 'ar' ? 'مرحباً بعودتك' : 'Welcome Back'}
                    </h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar'
                        ? 'ادخل ببيانات حسابك (مدير معمل، مسئول توزيع، محاسب، أو فني).'
                        : 'Sign in as Lab Owner, Manager, Dispatch Supervisor, Accountant, or Technician.'}
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                      <EnvelopeSimple weight="duotone" size={15} />
                      {lang === 'ar' ? 'البريد الإلكتروني أو موبايل الدكتور' : 'Email or doctor mobile'}
                    </label>
                    <input
                      type="text"
                      autoComplete="username"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputCls}
                      style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                        <LockKey weight="duotone" size={15} />
                        {lang === 'ar' ? 'كلمة المرور' : 'Password'}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot')
                          setForgotStep('request')
                          setForgotEmail(email)
                          setError(null)
                          setInfoMsg(null)
                        }}
                        className="cursor-pointer text-[11px] font-bold underline"
                        style={{ color: 'var(--brand-teal-ink)' }}
                      >
                        {lang === 'ar' ? 'نسيت كلمة المرور؟' : 'Forgot Password?'}
                      </button>
                    </div>
                    <input
                      type="password"
                      dir="ltr"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={inputCls}
                      style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-coral flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold disabled:opacity-60"
                  >
                    <SignIn weight="bold" size={17} />
                    {busy ? (lang === 'ar' ? 'جاري الدخول...' : 'Signing in...') : lang === 'ar' ? 'دخول إلى المعمل' : 'Enter Laboratory'}
                  </button>
                </form>
              ) : mode === 'forgot' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display flex items-center gap-2 text-lg font-bold">
                      <Key weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
                      {lang === 'ar' ? 'استعادة كلمة المرور بكود أمان مؤقت' : 'Supervised Password Reset'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login')
                        setError(null)
                      }}
                      className="cursor-pointer text-xs font-bold underline"
                      style={{ color: 'var(--brand-teal-ink)' }}
                    >
                      {lang === 'ar' ? 'رجوع للدخول' : 'Back to Login'}
                    </button>
                  </div>

                  <div className="flex rounded-xl p-1 text-xs font-bold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                    <button
                      type="button"
                      onClick={() => setForgotStep('request')}
                      className="flex-1 cursor-pointer rounded-lg py-1.5"
                      style={{
                        backgroundColor: forgotStep === 'request' ? 'var(--bg-surface-solid)' : 'transparent',
                        color: forgotStep === 'request' ? 'var(--ink-primary)' : 'var(--ink-muted)',
                      }}
                    >
                      {lang === 'ar' ? '1. إرسال طلب كود' : '1. Request Code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setForgotStep('reset')}
                      className="flex-1 cursor-pointer rounded-lg py-1.5"
                      style={{
                        backgroundColor: forgotStep === 'reset' ? 'var(--bg-surface-solid)' : 'transparent',
                        color: forgotStep === 'reset' ? 'var(--ink-primary)' : 'var(--ink-muted)',
                      }}
                    >
                      {lang === 'ar' ? '2. إدخال الكود وتعيين كلمة مرور' : '2. Enter 6-Digit Code'}
                    </button>
                  </div>

                  {forgotStep === 'request' ? (
                    <form onSubmit={handleForgotSubmit} className="space-y-3">
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar'
                          ? 'أدخل بريدك الإلكتروني ورقم موبايلك المسجل. سيصل طلب فوري لصاحب المعمل (للموظفين) أو لإدارة المنصة (لصاحب المعمل) لإصدار كود استعادة مؤقت من 6 أرقام صالح لمدة 30 دقيقة.'
                          : 'Enter your registered email & phone. Your Lab Owner (for staff) or Platform Admin (for lab owners) will issue a 30-min 6-digit one-time code.'}
                      </p>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}</label>
                        <input
                          type="email"
                          dir="ltr"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          className={inputCls}
                          style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'رقم الموبايل المسجل' : 'Registered Phone'}</label>
                        <input
                          dir="ltr"
                          required
                          placeholder="010xxxxxxxx"
                          value={forgotPhone}
                          onChange={(e) => setForgotPhone(e.target.value)}
                          className={inputCls}
                          style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="btn-coral w-full cursor-pointer rounded-2xl py-2.5 text-sm font-bold disabled:opacity-60"
                      >
                        {busy ? (lang === 'ar' ? 'جاري الإرسال...' : 'Sending...') : lang === 'ar' ? 'إرسال طلب كود الاستعادة' : 'Send Reset Request'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleResetSubmit} className="space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}</label>
                        <input
                          type="email"
                          dir="ltr"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          className={inputCls}
                          style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'كود الاستعادة (6 أرقام)' : '6-Digit Code'}</label>
                        <input
                          dir="ltr"
                          required
                          maxLength={6}
                          pattern="\d{6}"
                          placeholder="123456"
                          value={resetCode}
                          onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          className={`${inputCls} font-mono-code text-center text-base font-black tracking-[0.3em]`}
                          style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'كلمة المرور الجديدة' : 'New Password (8+ chars, Aa1)'}</label>
                        <input
                          type="password"
                          dir="ltr"
                          required
                          minLength={8}
                          value={newResetPassword}
                          onChange={(e) => setNewResetPassword(e.target.value)}
                          className={inputCls}
                          style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="btn-coral w-full cursor-pointer rounded-2xl py-2.5 text-sm font-bold disabled:opacity-60"
                      >
                        {busy ? (lang === 'ar' ? 'جاري التحديث...' : 'Updating...') : lang === 'ar' ? 'تعيين كلمة المرور الجديدة' : 'Confirm New Password'}
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-lg font-bold flex items-center gap-2">
                      <Buildings weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
                      {lang === 'ar' ? 'إنشاء مساحة معمل أسنان جديد' : 'Create a New Dental Lab Tenant'}
                    </h2>
                    <div
                      className="rounded-xl border px-3 py-2 text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
                    >
                      {lang === 'ar'
                        ? 'بعد التسجيل فريق Dent ERP هيتواصل معاك للموافقة، والفترة التجريبية المجانية (30 يوم) بتبدأ من وقت الموافقة (مرة واحدة لكل رقم موبايل). بعدها الباقات من 4,700 ج.م لـ 4 شهور.'
                        : 'After sign-up the Dent ERP team contacts you for approval; the 30-day free trial starts on approval (once per mobile). Packages then start at 4,700 EGP for 4 months.'}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'اسم المعمل (عربي)' : 'Lab Name (Arabic)'}</label>
                      <input required value={labNameAr} onChange={(e) => setLabNameAr(e.target.value)} placeholder="معمل إيليت دنتال" className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'اسم المعمل (إنجليزي - اختياري)' : 'Lab Name (English - optional)'}</label>
                      <input dir="ltr" value={labNameEn} onChange={(e) => setLabNameEn(e.target.value)} placeholder="Elite Dental Lab" className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'المحافظة' : 'Governorate'}</label>
                      <input required value={governorate} onChange={(e) => setGovernorate(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'المدينة / المنطقة' : 'City / Area'}</label>
                      <input required value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'رقم موبايل مصري (فريد)' : 'Egyptian Mobile (Unique)'}</label>
                      <input required dir="ltr" placeholder="010xxxxxxxx" value={phonePrimary} onChange={(e) => setPhonePrimary(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'اسم صاحب المعمل' : 'Owner Full Name'}</label>
                      <input required value={ownerFullName} onChange={(e) => setOwnerFullName(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'البريد الإلكتروني' : 'Owner Email'}</label>
                      <input type="email" required dir="ltr" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'كلمة المرور' : 'Password (8+ chars, Aa1)'}</label>
                      <input type="password" required minLength={8} dir="ltr" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }} />
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <input
                      type="checkbox"
                      checked={acceptTerms}
                      onChange={(e) => setAcceptTerms(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#76ABAE]"
                    />
                    <span>
                      {lang === 'ar' ? 'أوافق على ' : 'I accept the '}
                      <button
                        type="button"
                        onClick={() => setLegalTab('terms')}
                        className="cursor-pointer font-bold underline"
                        style={{ color: 'var(--brand-teal-ink)' }}
                      >
                        {lang === 'ar' ? 'شروط الاستخدام' : 'Terms of Service'}
                      </button>
                      {lang === 'ar' ? ' و' : ' & '}
                      <button
                        type="button"
                        onClick={() => setLegalTab('privacy')}
                        className="cursor-pointer font-bold underline"
                        style={{ color: 'var(--brand-teal-ink)' }}
                      >
                        {lang === 'ar' ? 'سياسة الخصوصية وحماية بيانات المعامل' : 'Privacy Policy'}
                      </button>
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy || !acceptTerms}
                    className="btn-coral mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold disabled:opacity-50"
                  >
                    <Sparkle weight="bold" size={16} />
                    {busy ? (lang === 'ar' ? 'جاري تجهيز المعمل...' : 'Provisioning Lab...') : lang === 'ar' ? 'إنشاء المعمل والدخول فوراً' : 'Create Lab & Sign In'}
                  </button>
                </form>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setLegalTab('terms')}
                  className="cursor-pointer font-bold hover:underline"
                  style={{ color: 'var(--brand-teal-ink)' }}
                >
                  {lang === 'ar' ? 'شروط الاستخدام' : 'Terms of Service'}
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setLegalTab('privacy')}
                  className="cursor-pointer font-bold hover:underline"
                  style={{ color: 'var(--brand-teal-ink)' }}
                >
                  {lang === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
                </button>
              </div>
              {SHOW_DEV_DEMO && (
                <span>
                  {IS_PREVIEW_MODE
                    ? lang === 'ar'
                      ? 'وضع المعاينة التفاعلية · اضغط على أي حساب أعلاه للتجربة الفورية'
                      : 'Interactive Preview · Click any role above to explore live'
                    : lang === 'ar'
                      ? 'بيئة تطوير · كلمة مرور التجربة: DentErp@123'
                      : 'Dev Mode · Demo Password: DentErp@123'}
                </span>
              )}
            </div>
          </SpotlightCard>
        </div>
      </div>

      {legalTab && (
        <Suspense fallback={null}>
          <LegalDocsModal lang={lang} initialTab={legalTab} onClose={() => setLegalTab(null)} />
        </Suspense>
      )}
    </div>
  )
}
