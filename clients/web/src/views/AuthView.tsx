import {
  Buildings,
  CubeTransparent,
  EnvelopeSimple,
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
import { useState, type FormEvent } from 'react'
import { BrandMark } from '../components/BrandMark'
import { DentalCrown3D } from '../components/DentalCrown3D'
import { SpotlightCard } from '../components/SpotlightCard'
import { useAuth } from '../context/AuthContext'
import type { Lang, Theme } from '../i18n/translations'

interface AuthViewProps {
  lang: Lang
  theme: Theme
  onToggleLang: () => void
  onToggleTheme: () => void
}

export function AuthView({ lang, theme, onToggleLang, onToggleTheme }: AuthViewProps) {
  const { login, registerLab } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('owner@nilelab.eg')
  const [password, setPassword] = useState('DentErp@123')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Register fields
  const [labNameAr, setLabNameAr] = useState('')
  const [labNameEn, setLabNameEn] = useState('')
  const [governorate, setGovernorate] = useState('القاهرة')
  const [city, setCity] = useState('مدينة نصر')
  const [phonePrimary, setPhonePrimary] = useState('010')
  const [ownerFullName, setOwnerFullName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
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
    setBusy(true)
    try {
      await registerLab({
        labNameAr,
        labNameEn,
        governorate,
        city,
        phonePrimary,
        ownerFullName,
        ownerEmail,
        password: regPassword,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setBusy(false)
    }
  }

  const inputCls =
    'w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-all duration-150 hover:border-[var(--border-strong)] focus:border-[var(--brand-teal)] focus:ring-2 focus:ring-[#76ABAE]/20'

  return (
    <div className="flex min-h-screen items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[1140px]">
        {/* Top Utility Strip */}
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

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Hero Column with Live 3D Crown */}
          <SpotlightCard variant="hero" className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
            <div className="space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#9FD0D3]">
                <CubeTransparent weight="duotone" size={15} />
                {lang === 'ar' ? 'معزول بالكامل لكل معمل · Multi-Tenant' : 'Strict Per-Lab Multi-Tenant Isolation'}
              </span>
              <h1 className="font-display text-2xl font-bold leading-snug text-white sm:text-3xl">
                {lang === 'ar'
                  ? 'كل حالات معملك، فواتيرك بهويتك، وحساباتك في مكان واحد.'
                  : 'Every dental case, branded lab invoice, and double-entry ledger in one workspace.'}
              </h1>
              <p className="text-xs leading-relaxed text-white/75 sm:text-sm">
                {lang === 'ar'
                  ? 'سجّل الدخول بحساب معملك لإدارة حالات الأسنان بخريطة FDI التفاعلية، تصدير شيتات Excel للدكاترة، إصدار فواتير مفردة أو مجمّعة باسم وبيانات معملك، ومتابعة الأرباح والضرائب المصرية ETA.'
                  : 'Sign in with your laboratory account for interactive FDI case intake, per-doctor Excel exports, single & consolidated branded PDF invoices, double-entry accounting, and Egyptian ETA e-invoicing.'}
              </p>
            </div>

            <div
              className="my-5 h-[220px] w-full overflow-hidden rounded-2xl border border-white/10"
              style={{
                background:
                  'radial-gradient(65% 65% at 50% 48%, rgba(118, 171, 174, 0.24) 0%, rgba(14, 17, 21, 0.45) 100%)',
              }}
            >
              <DentalCrown3D stage={3} shadeHex="#F6F1E4" className="h-full w-full" />
            </div>

            {/* Quick Multi-Tenant Demo Lab Switcher */}
            <div className="space-y-2 rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#9FD0D3]">
                <ShieldCheck weight="duotone" size={16} />
                {lang === 'ar' ? 'دخول سريع لتجربة عزل المعامل (Demo Labs):' : '1-Click Multi-Tenant Demo Laboratories:'}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickDemoLogin('owner@nilelab.eg')}
                  className="flex cursor-pointer flex-col rounded-xl border border-white/15 bg-white/8 p-2.5 text-start transition hover:-translate-y-0.5 hover:border-[#76ABAE] hover:bg-white/14 disabled:opacity-50"
                >
                  <span className="text-xs font-bold text-white">
                    {lang === 'ar' ? 'معمل النيل الرقمي (Lab 1)' : 'Nile Digital Lab (Lab 1)'}
                  </span>
                  <span dir="ltr" className="font-mono-code mt-0.5 text-[10px] text-white/65">
                    owner@nilelab.eg
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickDemoLogin('owner@cairolab.eg')}
                  className="flex cursor-pointer flex-col rounded-xl border border-white/15 bg-white/8 p-2.5 text-start transition hover:-translate-y-0.5 hover:border-[#FF5722] hover:bg-white/14 disabled:opacity-50"
                >
                  <span className="text-xs font-bold text-white">
                    {lang === 'ar' ? 'معمل القاهرة الدقيق (Lab 2)' : 'Cairo Precision Lab (Lab 2)'}
                  </span>
                  <span dir="ltr" className="font-mono-code mt-0.5 text-[10px] text-white/65">
                    owner@cairolab.eg
                  </span>
                </button>
              </div>
            </div>
          </SpotlightCard>

          {/* Right Auth Form Column */}
          <SpotlightCard interactive={false} className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
            <div>
              {/* Segmented Tabs */}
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
                        ? 'ادخل ببيانات معملك لتظهر لك حالاتك ودكاترتك وفواتيرك فقط.'
                        : 'Sign in to access your laboratory’s isolated cases, doctors, and invoices.'}
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                      <EnvelopeSimple weight="duotone" size={15} />
                      {lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputCls}
                      style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                      <LockKey weight="duotone" size={15} />
                      {lang === 'ar' ? 'كلمة المرور' : 'Password'}
                    </label>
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
                    {busy
                      ? lang === 'ar'
                        ? 'جاري الدخول...'
                        : 'Signing in...'
                      : lang === 'ar'
                        ? 'دخول إلى المعمل'
                        : 'Enter Laboratory'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3">
                  <div>
                    <h2 className="font-display text-lg font-bold flex items-center gap-2">
                      <Buildings weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
                      {lang === 'ar' ? 'إنشاء مساحة معمل أسنان جديد' : 'Create a New Dental Lab Tenant'}
                    </h2>
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar'
                        ? 'سيتم تجهيز كتالوج التركيبات ودليل الحسابات تلقائياً لمعملك فوراً.'
                        : 'Automatically provisions your isolated tenant, dental catalog, and chart of accounts.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'اسم المعمل (عربي)' : 'Lab Name (Arabic)'}</label>
                      <input
                        required
                        value={labNameAr}
                        onChange={(e) => setLabNameAr(e.target.value)}
                        placeholder="معمل إيليت دنتال"
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'اسم المعمل (إنجليزي)' : 'Lab Name (English)'}</label>
                      <input
                        required
                        dir="ltr"
                        value={labNameEn}
                        onChange={(e) => setLabNameEn(e.target.value)}
                        placeholder="Elite Dental Lab"
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'المحافظة' : 'Governorate'}</label>
                      <input
                        required
                        value={governorate}
                        onChange={(e) => setGovernorate(e.target.value)}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'المدينة / المنطقة' : 'City / Area'}</label>
                      <input
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'رقم هاتف المعمل' : 'Lab Phone'}</label>
                      <input
                        required
                        dir="ltr"
                        value={phonePrimary}
                        onChange={(e) => setPhonePrimary(e.target.value)}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'اسم صاحب المعمل' : 'Owner Full Name'}</label>
                      <input
                        required
                        value={ownerFullName}
                        onChange={(e) => setOwnerFullName(e.target.value)}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'البريد الإلكتروني' : 'Owner Email'}</label>
                      <input
                        type="email"
                        required
                        dir="ltr"
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{lang === 'ar' ? 'كلمة المرور' : 'Password (8+ chars, Aa1)'}</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        dir="ltr"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-coral mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold disabled:opacity-60"
                  >
                    <Sparkle weight="bold" size={16} />
                    {busy
                      ? lang === 'ar'
                        ? 'جاري تجهيز المعمل...'
                        : 'Provisioning Lab...'
                      : lang === 'ar'
                        ? 'إنشاء المعمل والدخول فوراً'
                        : 'Create Lab & Sign In'}
                  </button>
                </form>
              )}
            </div>

            <div className="mt-6 border-t pt-4 text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}>
              {lang === 'ar'
                ? 'كلمة السر للحسابات التجريبية: DentErp@123 — كل معمل يطبع فواتيره ببياناته ولوجو المعمل الخاص به.'
                : 'Demo password: DentErp@123 — Every lab tenant prints invoices with its own branding and strict data isolation.'}
            </div>
          </SpotlightCard>
        </div>
      </div>
    </div>
  )
}
