import {
  ArrowLeft,
  ArrowRight,
  ChartLineUp,
  CheckCircle,
  EnvelopeSimple,
  Factory,
  MapPin,
  Moon,
  PaperPlaneTilt,
  Phone,
  ShieldCheck,
  Sun,
  Tooth,
  WhatsappLogo,
} from '@phosphor-icons/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { authedFetch } from '../api/client'
import type { components } from '../api/schema'
import { BrandMark, BrandWordmark } from '../components/BrandMark'
import { SiteFooter } from '../components/SiteFooter'
import {
  findLegalDoc,
  LEGAL_DOCS,
  LEGAL_UPDATED_AT,
  LEGAL_VERSION,
  OFFICE_ADDRESS,
  OFFICE_MAP_URL,
  pickLegal,
  SUPPORT_EMAIL,
  SUPPORT_PHONE,
  SUPPORT_PHONE_INTL,
  type LegalSlug,
} from '../content/legalDocs'
import type { Lang, Theme } from '../i18n/translations'
import { appHref, legalPath, navigatePublic, type PublicRoute } from '../lib/publicRoutes'

interface PublicPageViewProps {
  route: PublicRoute
  lang: Lang
  theme: Theme
  onToggleLang: () => void
  onToggleTheme: () => void
}

export function PublicPageView({ route, lang, theme, onToggleLang, onToggleTheme }: PublicPageViewProps) {
  const isAr = lang === 'ar'
  const BackIcon = isAr ? ArrowRight : ArrowLeft

  return (
    <div className="flex min-h-screen flex-col" style={{ background: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}>
      <header className="border-b" style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-solid)' }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <button type="button" onClick={() => navigatePublic('/')} className="flex cursor-pointer items-center gap-2">
            <BrandMark size={32} />
            <span className="text-base font-extrabold"><BrandWordmark lang={lang} /></span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLang}
              className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
            >
              {isAr ? 'English' : 'العربية'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isAr ? 'تبديل المظهر' : 'Toggle theme'}
              className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
            >
              {theme === 'light' ? <Moon size={15} weight="bold" /> : <Sun size={15} weight="bold" />}
            </button>
            <button
              type="button"
              onClick={() => navigatePublic('/')}
              className="btn-coral flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
            >
              <BackIcon size={14} weight="bold" />
              {lang === 'ar' ? 'الرئيسية' : lang === 'fr' ? 'Accueil' : 'Home'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8">
        {route.kind === 'about' && <AboutPage lang={lang} />}
        {route.kind === 'contact' && <ContactPage lang={lang} />}
        {route.kind === 'legal' && <LegalPage lang={lang} slug={route.slug} />}
      </main>

      <SiteFooter lang={lang} />
    </div>
  )
}

function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
      {subtitle && (
        <p className="mt-2 max-w-3xl text-sm leading-7" style={{ color: 'var(--ink-secondary)' }}>
          {subtitle}
        </p>
      )}
    </div>
  )
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bento-card p-5 ${className}`}>{children}</div>
}

/* ----------------------------------------------------------------- About */

function AboutPage({ lang }: { lang: Lang }) {
  const isAr = lang === 'ar'
  const pillars = [
    {
      icon: <Tooth size={22} weight="duotone" />,
      title: isAr ? 'مصمم لمعامل الأسنان' : 'Built for dental labs',
      text: isAr
        ? 'استلام الحالات على مخطط الأسنان الكامل (32 سن)، مراحل الإنتاج، وتوزيع الشغل على الفنيين.'
        : 'Case intake on a full 32-tooth chart, production stages, and work assignment to technicians.',
    },
    {
      icon: <ChartLineUp size={22} weight="duotone" />,
      title: isAr ? 'فواتير وحسابات تلقائية' : 'Automatic invoicing & accounting',
      text: isAr
        ? 'فواتير مفردة أو مجمعة بهوية معملك، وقيود محاسبية مزدوجة تتسجل لوحدها، وكشوف حساب الأطباء.'
        : 'Single or consolidated lab-branded invoices, automatic double-entry journals, and doctor statements.',
    },
    {
      icon: <Factory size={22} weight="duotone" />,
      title: isAr ? 'مخزن وبلوكات وعمولات' : 'Inventory, blocks & commissions',
      text: isAr
        ? 'متابعة الخامات والبلوكات المستهلكة لكل حالة، وحساب عمولات ومرتبات الفنيين.'
        : 'Track materials and milling blocks per case, and compute technician commissions and payroll.',
    },
    {
      icon: <ShieldCheck size={22} weight="duotone" />,
      title: isAr ? 'بياناتك ملكك وفي أمان' : 'Your data, safe and yours',
      text: isAr
        ? 'عزل تام بين المعامل، صلاحيات دقيقة لكل موظف، سجل رقابة، ونسخ احتياطية يومية.'
        : 'Full isolation between labs, fine-grained staff permissions, an audit log, and daily backups.',
    },
  ]

  return (
    <div className="space-y-6">
      <PageTitle
        title={isAr ? 'من نحن' : 'About us'}
        subtitle={
          isAr
            ? 'دنت تاج نظام سحابي مصري لإدارة معامل الأسنان، اتعمل علشان يريّح صاحب المعمل من الورق والإكسيل ويخليه يعرف كل حالة فين وكل جنيه راح فين.'
            : 'Denttag is an Egyptian cloud system for running dental labs, built to free lab owners from paper and spreadsheets so they always know where every case is and where every pound went.'
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {pillars.map((p) => (
          <Card key={p.title}>
            <div className="mb-2 flex items-center gap-2" style={{ color: 'var(--brand-teal-ink)' }}>
              {p.icon}
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--ink-primary)' }}>
                {p.title}
              </h2>
            </div>
            <p className="text-sm leading-7" style={{ color: 'var(--ink-secondary)' }}>
              {p.text}
            </p>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="mb-2 text-base font-extrabold">{isAr ? 'رسالتنا' : 'Our mission'}</h2>
        <p className="text-sm leading-7" style={{ color: 'var(--ink-secondary)' }}>
          {isAr
            ? 'إننا نوفر لكل معمل أسنان في مصر، صغير أو كبير، أداة احترافية بسعر مناسب، بالعربي، وبتشتغل من الكمبيوتر والموبايل، مع دعم فني قريب منك.'
            : 'To give every dental lab in Egypt, small or large, a professional tool at a fair price, in Arabic, working on desktop and mobile, with support that is close to you.'}
        </p>
        <p className="mt-3 text-sm leading-7" style={{ color: 'var(--ink-secondary)' }}>
          {isAr ? 'تم تطوير النظام بواسطة ' : 'Developed by '}
          <a href="https://pharosline.com" target="_blank" rel="noopener" className="font-bold hover:underline" style={{ color: 'var(--brand-teal-ink)' }}>
            Pharosline.com
          </a>
          .
        </p>
      </Card>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => navigatePublic('/contact')}
          className="btn-coral cursor-pointer rounded-xl px-5 py-2.5 text-sm font-bold"
        >
          {isAr ? 'تواصل معنا' : 'Contact us'}
        </button>
        <button
          type="button"
          onClick={() => navigatePublic('/signup')}
          className="btn-surface cursor-pointer rounded-xl px-5 py-2.5 text-sm font-bold"
        >
          {isAr ? 'جرّب مجاناً 30 يوم' : 'Try it free for 30 days'}
        </button>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------- Contact */

const MIN_MESSAGE_LENGTH = 10
const MAX_MESSAGE_LENGTH = 4000
const HTTP_TOO_MANY_REQUESTS = 429
const RATE_LIMITED_CODE = 'contact_rate_limited'

const ERROR_MESSAGES: Record<string, Record<Lang, string>> = {
  contact_name_required: { ar: 'من فضلك اكتب اسمك.', en: 'Please enter your name.', fr: 'Veuillez saisir votre nom.' },
  contact_name_too_long: { ar: 'الاسم طويل جداً.', en: 'The name is too long.', fr: 'Le nom est trop long.' },
  contact_channel_required: {
    ar: 'اكتب بريدك الإلكتروني أو رقم موبايلك علشان نقدر نرد عليك.',
    en: 'Enter an email or a phone number so we can reply.',
    fr: 'Saisissez un e-mail ou un numéro de téléphone afin que nous puissions vous répondre.',
  },
  contact_email_invalid: { ar: 'البريد الإلكتروني غير صحيح.', en: 'Please enter a valid email address.', fr: 'Adresse e-mail invalide.' },
  contact_phone_invalid: { ar: 'رقم الموبايل غير صحيح.', en: 'Please enter a valid phone number.', fr: 'Numéro de téléphone invalide.' },
  [RATE_LIMITED_CODE]: {
    ar: 'محاولات كتير ورا بعض، استنى دقيقة وحاول تاني.',
    en: 'Too many attempts, please wait a minute and try again.',
    fr: 'Trop de tentatives, veuillez patienter une minute.',
  },
  contact_message_length: {
    ar: `الرسالة لازم تكون بين ${MIN_MESSAGE_LENGTH} و ${MAX_MESSAGE_LENGTH} حرف.`,
    en: `The message must be between ${MIN_MESSAGE_LENGTH} and ${MAX_MESSAGE_LENGTH} characters.`,
    fr: `Le message doit contenir entre ${MIN_MESSAGE_LENGTH} et ${MAX_MESSAGE_LENGTH} caractères.`,
  },
}

interface ContactForm {
  fullName: string
  email: string
  phone: string
  labName: string
  subject: string
  message: string
  website: string
}

const SUBMIT_LABELS: Record<'idle' | 'sending', Record<Lang, string>> = {
  idle: { ar: 'إرسال', en: 'Send', fr: 'Envoyer' },
  sending: { ar: 'جاري الإرسال...', en: 'Sending...', fr: 'Envoi...' },
}

const EMPTY_FORM: ContactForm = { fullName: '', email: '', phone: '', labName: '', subject: '', message: '', website: '' }

/** Mirrors the server rules so most mistakes show without a round trip; the server stays authoritative. */
function validateContact(form: ContactForm): string | null {
  if (!form.fullName.trim()) return 'contact_name_required'
  if (!form.email.trim() && !form.phone.trim()) return 'contact_channel_required'
  const length = form.message.trim().length
  if (length < MIN_MESSAGE_LENGTH || length > MAX_MESSAGE_LENGTH) return 'contact_message_length'
  return null
}

function errorCodeOf(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') return error.code
  return null
}

function ContactPage({ lang }: { lang: Lang }) {
  const isAr = lang === 'ar'
  const [form, setForm] = useState<ContactForm>(EMPTY_FORM)
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  const set = (field: keyof ContactForm) => (value: string) => setForm((f) => ({ ...f, [field]: value }))

  const messageFor = (code: string) =>
    ERROR_MESSAGES[code]?.[lang] ?? (isAr ? 'حصلت مشكلة، حاول تاني بعد شوية.' : 'Something went wrong, please try again shortly.')

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = validateContact(form)
    if (invalid) {
      setError(messageFor(invalid))
      return
    }
    setError(null)
    setStatus('sending')
    try {
      const body: components['schemas']['SubmitContactMessageRequest'] = {
        fullName: form.fullName,
        email: form.email || null,
        phone: form.phone || null,
        labName: form.labName || null,
        subject: form.subject || null,
        message: form.message,
        website: form.website || null,
      }
      // authedFetch also works in the in-browser demo preview; the endpoint itself is anonymous.
      const response = await authedFetch('/api/v1/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        const problem: unknown = await response.json().catch(() => null)
        const code = response.status === HTTP_TOO_MANY_REQUESTS ? RATE_LIMITED_CODE : errorCodeOf(problem)
        setError(messageFor(code ?? ''))
        setStatus('idle')
        return
      }
      setStatus('sent')
      setForm(EMPTY_FORM)
    } catch {
      setError(messageFor(''))
      setStatus('idle')
    }
  }

  const contactCards = [
    {
      icon: <EnvelopeSimple size={22} weight="duotone" />,
      label: isAr ? 'البريد الإلكتروني' : 'Email',
      value: SUPPORT_EMAIL,
      href: `mailto:${SUPPORT_EMAIL}`,
    },
    {
      icon: <Phone size={22} weight="duotone" />,
      label: isAr ? 'التليفون' : 'Phone',
      value: SUPPORT_PHONE,
      href: `tel:${SUPPORT_PHONE_INTL}`,
    },
    {
      icon: <WhatsappLogo size={22} weight="duotone" />,
      label: isAr ? 'واتساب' : 'WhatsApp',
      value: SUPPORT_PHONE,
      href: `https://wa.me/${SUPPORT_PHONE_INTL.replace('+', '')}`,
    },
    {
      icon: <MapPin size={22} weight="duotone" />,
      label: isAr ? 'العنوان' : 'Address',
      value: OFFICE_ADDRESS[lang],
      href: OFFICE_MAP_URL,
      isText: true,
    },
  ]

  const inputClass = 'w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2'
  const inputStyle = { borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-solid)', color: 'var(--ink-primary)' }

  return (
    <div className="space-y-6">
      <PageTitle
        title={isAr ? 'تواصل معنا' : 'Contact us'}
        subtitle={
          isAr
            ? 'عندك سؤال عن النظام، عايز عرض توضيحي لمعملك، أو محتاج مساعدة؟ ابعتلنا وهنرد عليك في أقرب وقت.'
            : 'A question about the system, a demo for your lab, or need help? Message us and we will get back to you soon.'
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <div className="space-y-3">
          {contactCards.map((c) => (
            <a
              key={c.label}
              href={c.href}
              target={c.href.startsWith('https') ? '_blank' : undefined}
              rel={c.href.startsWith('https') ? 'noopener' : undefined}
              className="bento-card flex items-center gap-3 p-4 transition hover:-translate-y-0.5"
            >
              <span style={{ color: 'var(--brand-teal-ink)' }}>{c.icon}</span>
              <span>
                <span className="block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {c.label}
                </span>
                <span className="block text-sm font-bold" dir={'isText' in c ? undefined : 'ltr'}>
                  {c.value}
                </span>
              </span>
            </a>
          ))}
          <p className="text-xs leading-6" style={{ color: 'var(--ink-muted)' }}>
            {isAr
              ? 'مواعيد الرد: من السبت للخميس، 10 الصبح لـ 6 المسا. لو إنت مشترك، تقدر كمان تفتح تذكرة دعم من جوه النظام.'
              : 'Replies Saturday to Thursday, 10 AM to 6 PM. Subscribers can also open a support ticket from inside the app.'}
          </p>
        </div>

        <Card>
          {status === 'sent' ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <CheckCircle size={48} weight="duotone" style={{ color: 'var(--brand-teal-ink)' }} />
              <h2 className="text-lg font-extrabold">{isAr ? 'وصلتنا رسالتك' : 'Message received'}</h2>
              <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
                {isAr ? 'شكراً لتواصلك، هنرد عليك في أقرب وقت.' : 'Thanks for reaching out, we will reply soon.'}
              </p>
              <button
                type="button"
                onClick={() => setStatus('idle')}
                className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
              >
                {isAr ? 'إرسال رسالة أخرى' : 'Send another message'}
              </button>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={isAr ? 'الاسم *' : 'Name *'}>
                  <input className={inputClass} style={inputStyle} value={form.fullName} onChange={(e) => set('fullName')(e.target.value)} maxLength={120} autoComplete="name" />
                </Field>
                <Field label={isAr ? 'اسم المعمل' : 'Lab name'}>
                  <input className={inputClass} style={inputStyle} value={form.labName} onChange={(e) => set('labName')(e.target.value)} maxLength={160} autoComplete="organization" />
                </Field>
                <Field label={isAr ? 'البريد الإلكتروني' : 'Email'}>
                  <input className={inputClass} style={inputStyle} type="email" dir="ltr" value={form.email} onChange={(e) => set('email')(e.target.value)} maxLength={256} autoComplete="email" />
                </Field>
                <Field label={isAr ? 'رقم الموبايل' : 'Mobile number'}>
                  <input className={inputClass} style={inputStyle} type="tel" dir="ltr" value={form.phone} onChange={(e) => set('phone')(e.target.value)} maxLength={20} autoComplete="tel" />
                </Field>
              </div>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {isAr ? '* اكتب البريد أو الموبايل (واحد منهم على الأقل).' : '* Enter an email or a mobile number (at least one).'}
              </p>
              <Field label={isAr ? 'الموضوع' : 'Subject'}>
                <input className={inputClass} style={inputStyle} value={form.subject} onChange={(e) => set('subject')(e.target.value)} maxLength={160} />
              </Field>
              <Field label={isAr ? 'رسالتك *' : 'Your message *'}>
                <textarea className={inputClass} style={inputStyle} rows={5} value={form.message} onChange={(e) => set('message')(e.target.value)} maxLength={MAX_MESSAGE_LENGTH} />
              </Field>

              {/* Honeypot: hidden from people, bots fill it in and get dropped by the server. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  Website
                  <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website')(e.target.value)} />
                </label>
              </div>

              {error && (
                <p role="alert" className="rounded-xl px-3 py-2 text-xs font-bold" style={{ background: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                  {error}
                </p>
              )}

              <p className="text-[11px] leading-5" style={{ color: 'var(--ink-muted)' }}>
                {isAr ? 'بإرسالك الرسالة توافق على معالجة بياناتك للرد عليك وفق ' : 'By sending this you agree we process your details to reply, as described in our '}
                <a href={appHref(legalPath('privacy'))} target="_blank" rel="noopener" className="font-bold underline" style={{ color: 'var(--brand-teal-ink)' }}>
                  {isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}
                </a>
                .
              </p>

              <button
                type="submit"
                disabled={status === 'sending'}
                className="btn-coral flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold disabled:opacity-60"
              >
                <PaperPlaneTilt size={16} weight="bold" />
                {SUBMIT_LABELS[status === 'sending' ? 'sending' : 'idle'][lang]}
              </button>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
        {label}
      </span>
      {children}
    </label>
  )
}

/* ----------------------------------------------------------------- Legal */

function LegalPage({ lang, slug }: { lang: Lang; slug: LegalSlug }) {
  const isAr = lang === 'ar'
  const doc = findLegalDoc(slug)
  if (!doc) return null

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <nav aria-label={isAr ? 'السياسات' : 'Policies'} className="lg:sticky lg:top-6 lg:self-start">
        <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
          {LEGAL_DOCS.map((d) => {
            const active = d.slug === slug
            return (
              <li key={d.slug}>
                <a
                  href={appHref(legalPath(d.slug))}
                  onClick={(e) => {
                    e.preventDefault()
                    navigatePublic(legalPath(d.slug))
                  }}
                  aria-current={active ? 'page' : undefined}
                  className="block rounded-xl px-3 py-2 text-xs font-bold transition"
                  style={{
                    background: active ? 'var(--bg-surface-solid)' : 'transparent',
                    color: active ? 'var(--brand-teal-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  {pickLegal(d.title, lang)}
                </a>
              </li>
            )
          })}
        </ul>
      </nav>

      <article className="bento-card p-6">
        <h1 className="text-2xl font-extrabold">{pickLegal(doc.title, lang)}</h1>
        <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
          {isAr ? `الإصدار ${LEGAL_VERSION} · آخر تحديث ${LEGAL_UPDATED_AT}` : `Version ${LEGAL_VERSION} · Last updated ${LEGAL_UPDATED_AT}`}
        </p>
        <p className="mt-3 text-sm leading-7" style={{ color: 'var(--ink-secondary)' }}>
          {pickLegal(doc.summary, lang)}
        </p>
        <div className="mt-5 space-y-5 text-sm leading-7" style={{ color: 'var(--ink-secondary)' }}>
          {pickLegal(doc.sections, lang).map((s) => (
            <section key={s.heading}>
              <h2 className="mb-1 text-sm font-extrabold" style={{ color: 'var(--ink-primary)' }}>
                {s.heading}
              </h2>
              {s.paragraphs?.map((p) => <p key={p}>{p}</p>)}
              {s.bullets && (
                <ul className="list-disc space-y-1 ps-5">
                  {s.bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </article>
    </div>
  )
}
