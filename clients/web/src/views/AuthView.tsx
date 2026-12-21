import {
  ArrowLeft,
  Buildings,
  CheckCircle,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  Key,
  LockKey,
  MoonStars,
  ShieldCheck,
  SignIn,
  SunHorizon,
  Translate,
} from '../components/icons'
import { lazy, Suspense, useState, type FormEvent, type ReactNode } from 'react'
import { authedJson } from '../api/client'
import { pickLang } from '../api/enums'
import { BrandMark, BrandWordmark } from '../components/BrandMark'
import { EmailVerifyLinkNotice } from '../components/EmailVerification'
import { PwaInstallBanner } from '../components/PwaInstallBanner'
import { SiteFooter } from '../components/SiteFooter'
import { useAuth } from '../context/useAuth'
import type { Lang, Theme } from '../i18n/translations'
import { appHref, legalPath, navigatePublic } from '../lib/publicRoutes'
import { useOnValueChange } from '../hooks/useOnValueChange'

const DentalCrown3D = lazy(async () => {
  const m = await import('../components/DentalCrown3D')
  return { default: m.DentalCrown3D }
})

const SHOW_DEV_DEMO = import.meta.env.DEV || import.meta.env.VITE_DEMO_PREVIEW === 'true'
const DEMO_PASSWORD = 'Denttag@123'
const PLATFORM_DEMO_PASSWORD = 'Admin@12345'
const RESET_CODE_LENGTH = 6
/** The 3D crown only loads on wide screens; phones get the form and the plans without the WebGL cost. */
const WIDE_SCREEN_PX = 1024

type AuthMode = 'login' | 'register' | 'forgot'
type ForgotStep = 'request' | 'reset'

interface Plan {
  ar: string
  en: string
  freeAr: string
  freeEn: string
  oldPrice: number
  price: number
  highlight: boolean
}

// Mirrors the server's plan catalog (25% off + free months); the checkout always charges the server price.
const QUARTERLY_LIST_PRICE_EGP = 6250
const QUARTERLY_PRICE_EGP = 4700
const SEMIANNUAL_LIST_PRICE_EGP = 12000
const SEMIANNUAL_PRICE_EGP = 9000
const ANNUAL_LIST_PRICE_EGP = 25000
const ANNUAL_PRICE_EGP = 18750

const PLANS: Plan[] = [
  { ar: '3 شهور', en: '3 months', freeAr: '+ شهر مجاناً', freeEn: '+ 1 month free', oldPrice: QUARTERLY_LIST_PRICE_EGP, price: QUARTERLY_PRICE_EGP, highlight: false },
  { ar: '6 شهور', en: '6 months', freeAr: '+ شهرين مجاناً', freeEn: '+ 2 months free', oldPrice: SEMIANNUAL_LIST_PRICE_EGP, price: SEMIANNUAL_PRICE_EGP, highlight: false },
  { ar: 'سنة', en: '12 months', freeAr: '+ 3 شهور مجاناً', freeEn: '+ 3 months free', oldPrice: ANNUAL_LIST_PRICE_EGP, price: ANNUAL_PRICE_EGP, highlight: true },
]

// Matches any character that is not a digit, so "12 34-56" keeps only "123456"; "123456" has nothing to strip.
// Try it: https://regex101.com/?regex=%5CD&testString=12%2034-56&flags=g
const NON_DIGITS = /\D/g

const DEMO_LAB_ACCOUNTS = [
  { email: 'owner@nilelab.eg', ar: 'مدير معمل النيل', en: 'Nile Lab owner', password: DEMO_PASSWORD },
  { email: 'owner@cairolab.eg', ar: 'معمل القاهرة', en: 'Cairo Lab', password: DEMO_PASSWORD },
  { email: 'supervisor@nilelab.eg', ar: 'مسئول التوزيع', en: 'Dispatch', password: DEMO_PASSWORD },
  { email: 'porcelain@nilelab.eg', ar: 'فني بورسلين', en: 'Porcelain tech', password: DEMO_PASSWORD },
  { email: 'admin@denttag.eg', ar: 'صاحب المنصة (CEO)', en: 'Platform CEO', password: PLATFORM_DEMO_PASSWORD },
  { email: 'ops@denttag.eg', ar: 'أدمن المنصة', en: 'Platform admin', password: PLATFORM_DEMO_PASSWORD },
]

interface AuthViewProps {
  lang: Lang
  theme: Theme
  initialMode?: AuthMode
  onToggleLang: () => void
  onToggleTheme: () => void
}

const inputCls =
  'w-full rounded-xl border py-3 text-sm transition-all duration-150 hover:border-[var(--border-strong)] focus:border-[var(--brand-teal)] focus:ring-2 focus:ring-[#76ABAE]/20'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }

/** Text input with a leading icon, the field style used across the sign-in card. */
function IconField({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 start-3.5 flex items-center" style={{ color: 'var(--ink-muted)' }}>
        {icon}
      </span>
      {children}
    </div>
  )
}

/** Western digits, like every other money figure in the app. */
function fmtEgp(n: number) {
  return n.toLocaleString('en-US')
}

export function AuthView({ lang, theme, initialMode = 'login', onToggleLang, onToggleTheme }: AuthViewProps) {
  const { login, registerLab, expiredNotice, clearExpiredNotice } = useAuth()
  const tr = (ar: string, en: string, fr?: string) => pickLang(lang, ar, en, fr)

  const [mode, setMode] = useState<AuthMode>(initialMode)
  useOnValueChange(initialMode, setMode)
  const [forgotStep, setForgotStep] = useState<ForgotStep>('request')
  const [email, setEmail] = useState(SHOW_DEV_DEMO ? 'owner@nilelab.eg' : '')
  const [password, setPassword] = useState(SHOW_DEV_DEMO ? DEMO_PASSWORD : '')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [infoMsg, setInfoMsg] = useState<string | null>(null)

  const [labNameAr, setLabNameAr] = useState('')
  const [labNameEn, setLabNameEn] = useState('')
  const [governorate, setGovernorate] = useState('القاهرة')
  const [city, setCity] = useState('مدينة نصر')
  const [phonePrimary, setPhonePrimary] = useState('')
  const [ownerFullName, setOwnerFullName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [acceptTerms, setAcceptTerms] = useState(false)

  const [forgotEmail, setForgotEmail] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [newResetPassword, setNewResetPassword] = useState('')

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setInfoMsg(null)
    if (next === 'forgot') {
      setForgotStep('request')
      setForgotEmail(email.includes('@') ? email : '')
    } else if (typeof window !== 'undefined') {
      const target = next === 'register' ? appHref('/signup') : appHref('/login')
      if (window.location.pathname !== target) {
        window.history.replaceState(null, '', target)
      }
    }
  }

  const run = async (action: () => Promise<void>, fallbackError: string) => {
    setError(null)
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackError)
    } finally {
      setBusy(false)
    }
  }

  const handleLogin = (e: FormEvent) => {
    e.preventDefault()
    setInfoMsg(null)
    void run(async () => {
      await login(email, password)
    }, 'Login failed')
  }

  const handleDemoLogin = (demoEmail: string, demoPassword: string) => {
    if (!SHOW_DEV_DEMO) return
    setEmail(demoEmail)
    setPassword(demoPassword)
    void run(async () => {
      await login(demoEmail, demoPassword)
    }, 'Demo login failed')
  }

  const handleRegister = (e: FormEvent) => {
    e.preventDefault()
    if (!acceptTerms) {
      setError(tr('يجب الموافقة على شروط الاستخدام وسياسة الخصوصية أولاً.', 'Please accept the Terms & Privacy Policy first.'))
      return
    }
    void run(async () => {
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
    }, 'Registration failed')
  }

  const handleForgotSubmit = (e: FormEvent) => {
    e.preventDefault()
    setInfoMsg(null)
    void run(async () => {
      const res = await authedJson<{ message: string }>('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail.trim() }),
      })
      setInfoMsg(res.message)
      setForgotStep('reset')
    }, 'Request failed')
  }

  const handleResetSubmit = (e: FormEvent) => {
    e.preventDefault()
    setInfoMsg(null)
    void run(async () => {
      await authedJson('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail.trim(), code: resetCode.trim(), newPassword: newResetPassword }),
      })
      setEmail(forgotEmail.trim())
      setPassword('')
      setResetCode('')
      setNewResetPassword('')
      setMode('login')
      setInfoMsg(tr('تم تغيير كلمة المرور بنجاح ✓ سجل دخولك بالكلمة الجديدة.', 'Password changed ✓ Sign in with your new password.'))
    }, 'Reset failed')
  }

  const showCrown = typeof window !== 'undefined' && window.innerWidth >= WIDE_SCREEN_PX

  const loginLabel = busy ? tr('جاري الدخول...', 'Signing in...', 'Connexion...') : tr('تسجيل الدخول', 'Sign in', 'Se connecter')
  const registerLabel = busy ? tr('جاري تجهيز المعمل...', 'Creating your lab...', 'Création du labo...') : tr('إنشاء حساب المعمل', 'Create lab account', 'Créer le compte laboratoire')
  const sendCodeLabel = busy ? tr('جاري الإرسال...', 'Sending...', 'Envoi...') : tr('ابعتلي كود الاستعادة', 'Send me a reset code', 'Envoyer le code')
  const resetLabel = busy ? tr('جاري الحفظ...', 'Saving...', 'Enregistrement...') : tr('حفظ كلمة المرور الجديدة', 'Save new password', 'Enregistrer le mot de passe')

  const headings: Record<AuthMode, { title: string; subtitle: string }> = {
    login: { title: tr('مرحباً بعودتك', 'Welcome back', 'Bon retour'), subtitle: tr('سجّل دخولك لحساب معملك', 'Sign in to your lab account', 'Connectez-vous à votre laboratoire dentaire') },
    register: { title: tr('سجّل معملك', 'Register your lab', 'Inscrire votre laboratoire'), subtitle: tr('شهر تجريبي مجاني بعد موافقة فريق دنت تاج', '30-day free trial once our team approves your lab', 'Essai gratuit de 30 jours après validation') },
    forgot: { title: tr('نسيت كلمة المرور؟', 'Forgot your password?', 'Mot de passe oublié ?'), subtitle: tr('هنبعتلك كود من 6 أرقام تغيّر بيه كلمة المرور', 'We will send you a 6-digit code to set a new one', 'Un code à 6 chiffres vous sera envoyé') },
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-[1180px] space-y-3">
        <PwaInstallBanner lang={lang} />
        <EmailVerifyLinkNotice lang={lang} />

        <div className="bento-card grid grid-cols-1 gap-3 p-3 sm:p-4 lg:min-h-[min(760px,calc(100vh-2.5rem))] lg:grid-cols-2 lg:gap-4">
          {/* Brand & plans panel — below the form on phones, beside it on desktop */}
          <section className="bento-hero relative order-2 flex flex-col overflow-hidden rounded-3xl p-5 sm:p-8 lg:order-1">
            <div
              aria-hidden
              className="pointer-events-none absolute -end-24 -top-24 h-72 w-72 rounded-full opacity-40 blur-3xl"
              style={{ background: 'radial-gradient(circle, #76ABAE 0%, transparent 70%)' }}
            />
            <div className="relative space-y-3">
              <h1 className="font-display text-2xl font-bold leading-snug text-white sm:text-[32px] sm:leading-tight">
                {tr('حالات معملك، فنيّينك، مخزنك، وحساباتك في مكان واحد.', 'Your cases, technicians, stock and accounts in one place.', 'Vos cas, prothésistes, stocks et comptabilité réunis.')}
              </h1>
              <p className="text-sm text-white/70">{tr('نظام إدارة معامل الأسنان في مصر', 'The dental lab management system for Egypt', 'Système de gestion pour laboratoires de prothèse dentaire')}</p>
            </div>

            {showCrown && (
              <div className="relative -my-2 hidden min-h-[200px] flex-1 lg:block">
                <Suspense fallback={null}>
                  <DentalCrown3D stage={3} shadeHex="#F6F1E4" className="h-full w-full" />
                </Suspense>
              </div>
            )}

            <div className="relative mt-5 space-y-3 lg:mt-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-white">{tr('الباقات', 'Plans')}</p>
                <span className="rounded-full bg-[#BF360C] px-2.5 py-1 text-[11px] font-bold text-white">
                  {tr('خصم 25% على كل الباقات', '25% off every plan')}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {PLANS.map((p) => (
                  <div
                    key={p.en}
                    className="relative flex flex-col rounded-2xl border p-2.5 text-center sm:p-3"
                    style={{
                      borderColor: p.highlight ? '#FF8A65' : 'rgba(255,255,255,0.14)',
                      backgroundColor: p.highlight ? 'rgba(255,87,34,0.14)' : 'rgba(255,255,255,0.06)',
                    }}
                  >
                    {p.highlight && (
                      <span className="absolute -top-2.5 start-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#BF360C] px-2 py-0.5 text-[11px] font-bold text-white rtl:translate-x-1/2">
                        {tr('الأوفر', 'Best value')}
                      </span>
                    )}
                    <p className="text-sm font-bold text-white">{tr(p.ar, p.en)}</p>
                    <p className="text-[11px] font-semibold text-[#9FD0D3]">{tr(p.freeAr, p.freeEn)}</p>
                    <p className="font-num mt-2 text-[11px] text-white/70 line-through">{fmtEgp(p.oldPrice)}</p>
                    <p className="font-num text-base font-bold leading-tight text-white sm:text-lg">{fmtEgp(p.price)}</p>
                    <p className="text-[11px] text-white/60">{tr('ج.م', 'EGP')}</p>
                  </div>
                ))}
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-white/75">
                <ShieldCheck size={15} className="shrink-0 text-[#9FD0D3]" />
                {tr('شهر تجريبي مجاني · الدفع بإنستا باي أو أي محفظة موبايل', '30-day free trial · pay by InstaPay or any mobile wallet')}
              </p>
            </div>
          </section>

          {/* Form panel */}
          <section className="order-1 flex flex-col rounded-3xl px-2 py-3 sm:px-6 lg:order-2 lg:px-10">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigatePublic('/')}
                className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <ArrowLeft size={14} className="rtl:rotate-180" />
                <span>{tr('الموقع الرئيسي', 'Website', 'Site web')}</span>
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={onToggleLang} className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold">
                  <Translate size={15} style={{ color: 'var(--brand-teal-ink)' }} />
                  {lang === 'ar' ? 'EN / FR' : lang === 'en' ? 'Français' : 'العربية'}
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'light' ? tr('الوضع الداكن', 'Dark mode') : tr('الوضع الفاتح', 'Light mode')}
                  className="btn-surface inline-flex cursor-pointer items-center rounded-xl px-2.5 py-1.5"
                >
                  {theme === 'light' ? <MoonStars size={16} /> : <SunHorizon size={16} className="text-[#FF7043]" />}
                </button>
              </div>
            </div>

            <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-4">
              <div className="mb-6 text-center">
                <div className="mb-4 inline-flex items-center gap-2.5">
                  <BrandMark size={42} />
                  <span className="font-display text-2xl font-bold">
                    <BrandWordmark lang={lang} />
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold sm:text-3xl">{headings[mode].title}</h2>
                <p className="mt-1.5 text-sm" style={{ color: 'var(--ink-muted)' }}>{headings[mode].subtitle}</p>
              </div>

              {expiredNotice && (
                <div className="mb-4 flex items-start justify-between gap-2 rounded-2xl border p-3 text-xs font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)', color: 'var(--accent-coral-ink)' }}>
                  <span>{expiredNotice}</span>
                  <button type="button" onClick={clearExpiredNotice} className="shrink-0 cursor-pointer text-[11px] underline">
                    {tr('إغلاق', 'Close')}
                  </button>
                </div>
              )}
              {infoMsg && (
                <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', borderColor: 'var(--semantic-success)', color: 'var(--semantic-success)' }}>
                  <CheckCircle size={16} className="mt-px shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              )}
              {error && (
                <div role="alert" className="mb-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)', color: 'var(--accent-coral-ink)' }}>
                  {error}
                </div>
              )}

              {mode === 'login' && (
                <form onSubmit={handleLogin} className="space-y-3.5">
                  <IconField icon={<EnvelopeSimple size={18} />}>
                    <input
                      type="text"
                      autoComplete="username"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={tr('البريد الإلكتروني أو موبايل الدكتور', 'Email or doctor mobile', 'E-mail ou téléphone du dentiste')}
                      aria-label={tr('البريد الإلكتروني أو موبايل الدكتور', 'Email or doctor mobile', 'E-mail ou téléphone du dentiste')}
                      className={`${inputCls} px-11 text-start placeholder:text-start`}
                      style={inputStyle}
                    />
                  </IconField>
                  <div>
                    <IconField icon={<LockKey size={18} />}>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        dir="ltr"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={tr('كلمة المرور', 'Password', 'Mot de passe')}
                        aria-label={tr('كلمة المرور', 'Password', 'Mot de passe')}
                        className={`${inputCls} px-11 text-start placeholder:text-start`}
                        style={inputStyle}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? tr('إخفاء كلمة المرور', 'Hide password') : tr('إظهار كلمة المرور', 'Show password')}
                        className="absolute inset-y-0 end-2 flex cursor-pointer items-center px-1.5"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                      </button>
                    </IconField>
                    <div className="mt-2 flex justify-end">
                      <button type="button" onClick={() => switchMode('forgot')} className="cursor-pointer text-xs font-semibold hover:underline" style={{ color: 'var(--brand-teal-ink)' }}>
                        {tr('نسيت كلمة المرور؟', 'Forgot password?', 'Mot de passe oublié ?')}
                      </button>
                    </div>
                  </div>
                  <button type="submit" disabled={busy} className="btn-coral flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold disabled:opacity-60">
                    <SignIn size={17} />
                    {loginLabel}
                  </button>
                  <p className="pt-2 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {tr('معندكش حساب؟ ', 'No account yet? ', 'Pas encore de compte ? ')}
                    <button type="button" onClick={() => switchMode('register')} className="cursor-pointer font-bold hover:underline" style={{ color: 'var(--accent-coral-ink)' }}>
                      {tr('سجّل معملك مجاناً', 'Register your lab for free', 'Inscrire votre laboratoire gratuitement')}
                    </button>
                  </p>
                </form>
              )}

              {mode === 'forgot' && (
                <div className="space-y-3.5">
                  {forgotStep === 'request' ? (
                    <form onSubmit={handleForgotSubmit} className="space-y-3.5">
                      <IconField icon={<EnvelopeSimple size={18} />}>
                        <input
                          type="email"
                          dir="ltr"
                          required
                          autoComplete="email"
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder={tr('البريد الإلكتروني المسجل', 'Your registered email')}
                          aria-label={tr('البريد الإلكتروني المسجل', 'Your registered email')}
                          className={`${inputCls} px-11 text-start placeholder:text-start`}
                          style={inputStyle}
                        />
                      </IconField>
                      <button type="submit" disabled={busy} className="btn-coral w-full cursor-pointer rounded-xl py-3.5 text-sm font-bold disabled:opacity-60">
                        {sendCodeLabel}
                      </button>
                      <button type="button" onClick={() => setForgotStep('reset')} className="w-full cursor-pointer text-center text-xs font-semibold hover:underline" style={{ color: 'var(--brand-teal-ink)' }}>
                        {tr('معايا كود بالفعل', 'I already have a code')}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleResetSubmit} className="space-y-3.5">
                      <IconField icon={<EnvelopeSimple size={18} />}>
                        <input
                          type="email"
                          dir="ltr"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder={tr('البريد الإلكتروني', 'Email')}
                          aria-label={tr('البريد الإلكتروني', 'Email')}
                          className={`${inputCls} px-11 text-start placeholder:text-start`}
                          style={inputStyle}
                        />
                      </IconField>
                      <input
                        dir="ltr"
                        required
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={RESET_CODE_LENGTH}
                        pattern="\d{6}"
                        placeholder="••••••"
                        aria-label={tr('كود الاستعادة (6 أرقام)', '6-digit code')}
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(NON_DIGITS, '').slice(0, RESET_CODE_LENGTH))}
                        className={`${inputCls} font-mono-code px-3.5 text-center text-xl font-black tracking-[0.5em]`}
                        style={inputStyle}
                      />
                      <IconField icon={<Key size={18} />}>
                        <input
                          type="password"
                          dir="ltr"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={newResetPassword}
                          onChange={(e) => setNewResetPassword(e.target.value)}
                          placeholder={tr('كلمة المرور الجديدة (8 حروف وأرقام على الأقل)', 'New password (8+ chars, Aa1)')}
                          aria-label={tr('كلمة المرور الجديدة', 'New password')}
                          className={`${inputCls} px-11 text-start placeholder:text-start`}
                          style={inputStyle}
                        />
                      </IconField>
                      <button type="submit" disabled={busy} className="btn-coral w-full cursor-pointer rounded-xl py-3.5 text-sm font-bold disabled:opacity-60">
                        {resetLabel}
                      </button>
                      <button type="button" onClick={() => setForgotStep('request')} className="w-full cursor-pointer text-center text-xs font-semibold hover:underline" style={{ color: 'var(--brand-teal-ink)' }}>
                        {tr('ابعتلي كود جديد', 'Send me a new code')}
                      </button>
                    </form>
                  )}
                  <button type="button" onClick={() => switchMode('login')} className="mx-auto flex cursor-pointer items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                    <ArrowLeft size={14} className="rtl:rotate-180" />
                    {tr('رجوع لتسجيل الدخول', 'Back to sign in')}
                  </button>
                </div>
              )}

              {mode === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="block text-start">
                      <span className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{tr('اسم المعمل بالعربي', 'Lab name (Arabic)', 'Nom du labo (arabe)')}</span>
                      <input required value={labNameAr} onChange={(e) => setLabNameAr(e.target.value)} placeholder={tr('مثال: معمل النور', 'e.g. Al Nour Lab', 'ex. Labo Al Nour')} className={`${inputCls} px-3.5`} style={inputStyle} />
                    </label>
                    <label className="block text-start">
                      <span className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{tr('اسم المعمل بالإنجليزي (اختياري)', 'Lab name in English (optional)', 'Nom du labo en anglais (optionnel)')}</span>
                      <input dir="ltr" value={labNameEn} onChange={(e) => setLabNameEn(e.target.value)} placeholder="e.g. Al Nour Dental Lab" className={`${inputCls} px-3.5`} style={inputStyle} />
                    </label>
                    <label className="block text-start">
                      <span className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{tr('المحافظة', 'Governorate', 'Gouvernorat')}</span>
                      <input required value={governorate} onChange={(e) => setGovernorate(e.target.value)} placeholder={tr('مثال: القاهرة', 'e.g. Cairo', 'ex. Le Caire')} className={`${inputCls} px-3.5`} style={inputStyle} />
                    </label>
                    <label className="block text-start">
                      <span className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{tr('المدينة / المنطقة', 'City / area', 'Ville / quartier')}</span>
                      <input required value={city} onChange={(e) => setCity(e.target.value)} placeholder={tr('مثال: مدينة نصر', 'e.g. Nasr City', 'ex. Nasr City')} className={`${inputCls} px-3.5`} style={inputStyle} />
                    </label>
                    <label className="block text-start">
                      <span className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{tr('اسمك (صاحب المعمل)', 'Your name (lab owner)', 'Votre nom (propriétaire)')}</span>
                      <input required value={ownerFullName} onChange={(e) => setOwnerFullName(e.target.value)} placeholder={tr('مثال: د. أحمد محمد', 'e.g. Dr. Ahmed Mohamed', 'ex. Dr Ahmed Mohamed')} className={`${inputCls} px-3.5`} style={inputStyle} />
                    </label>
                    <label className="block text-start">
                      <span className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{tr('رقم الموبايل', 'Mobile number', 'Mobile')}</span>
                      <input required dir="ltr" placeholder="010xxxxxxxx" value={phonePrimary} onChange={(e) => setPhonePrimary(e.target.value)} className={`${inputCls} px-3.5 text-start`} style={inputStyle} />
                    </label>
                    <label className="block text-start">
                      <span className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{tr('البريد الإلكتروني', 'Email', 'E-mail')}</span>
                      <input type="email" required dir="ltr" autoComplete="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="name@example.com" className={`${inputCls} px-3.5 text-start placeholder:text-start`} style={inputStyle} />
                    </label>
                    <label className="block text-start">
                      <span className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{tr('كلمة المرور', 'Password', 'Mot de passe')}</span>
                      <input type="password" required minLength={8} dir="ltr" autoComplete="new-password" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder={tr('8 حروف على الأقل، فيها حرف كبير وصغير ورقم', '8+ characters with upper, lower case and a digit', '8+ caractères, majuscule, minuscule et chiffre')} className={`${inputCls} px-3.5 text-start placeholder:text-start`} style={inputStyle} />
                    </label>
                  </div>
                  <p className="flex items-start gap-1.5 text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                    <EnvelopeSimple size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--brand-teal-ink)' }} />
                    {tr('هنبعتلك رابط تأكيد على بريدك، وفريق دنت تاج هيتواصل معاك للموافقة على المعمل.', 'We will email you a confirmation link, and our team will contact you to approve the lab.')}
                  </p>
                  <label className="flex cursor-pointer items-start gap-2 text-xs">
                    <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#76ABAE]" />
                    <span>
                      {tr('أوافق على ', 'I accept the ')}
                      <a href={appHref(legalPath('terms'))} target="_blank" rel="noopener" className="font-bold underline" style={{ color: 'var(--brand-teal-ink)' }}>
                        {tr('شروط الاستخدام', 'Terms of Service')}
                      </a>
                      {tr(' و', ' & ')}
                      <a href={appHref(legalPath('privacy'))} target="_blank" rel="noopener" className="font-bold underline" style={{ color: 'var(--brand-teal-ink)' }}>
                        {tr('سياسة الخصوصية', 'Privacy Policy')}
                      </a>
                    </span>
                  </label>
                  <button type="submit" disabled={busy || !acceptTerms} className="btn-coral flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold disabled:opacity-50">
                    {registerLabel}
                  </button>
                  <p className="text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {tr('عندك حساب بالفعل؟ ', 'Already have an account? ')}
                    <button type="button" onClick={() => switchMode('login')} className="cursor-pointer font-bold hover:underline" style={{ color: 'var(--brand-teal-ink)' }}>
                      {tr('سجّل دخولك', 'Sign in')}
                    </button>
                  </p>
                </form>
              )}

              {/* One-click demo accounts: development builds and the public preview only, never production */}
              {SHOW_DEV_DEMO && mode === 'login' && (
                <details className="mt-6 rounded-2xl border px-3.5 py-2.5 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                  <summary className="flex cursor-pointer items-center gap-1.5 font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    <Buildings size={15} />
                    {tr('حسابات تجريبية (دخول بضغطة)', 'Demo accounts (one click)')}
                  </summary>
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                    {DEMO_LAB_ACCOUNTS.map((acct) => (
                      <button
                        key={acct.email}
                        type="button"
                        disabled={busy}
                        onClick={() => handleDemoLogin(acct.email, acct.password)}
                        className="btn-surface flex cursor-pointer flex-col rounded-xl px-2.5 py-2 text-start disabled:opacity-50"
                      >
                        <span className="text-[11px] font-bold">{tr(acct.ar, acct.en)}</span>
                        <span dir="ltr" className="font-mono-code truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>{acct.email}</span>
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </div>
          </section>
        </div>
        <SiteFooter lang={lang} variant="compact" />
      </div>
    </div>
  )
}
