import { ArrowClockwise, HourglassMedium, SignOut, WhatsappLogo, XCircle } from '../components/icons'
import { useState } from 'react'
import { BrandMark, BrandWordmark } from '../components/BrandMark'
import { useAuth } from '../context/AuthContext'
import { EmailUnverifiedBanner, EmailVerifyLinkNotice } from '../components/EmailVerification'
import type { Lang } from '../i18n/translations'
import { SUPPORT_PHONE, SUPPORT_PHONE_INTL } from '../content/legalDocs'

const WHATSAPP_HREF = `https://wa.me/${SUPPORT_PHONE_INTL.replace('+', '')}`

/** Shown to a self-registered lab until the platform approves it (or after a rejection). */
export default function LabPendingApprovalView({ lang, rejected }: { lang: Lang; rejected: boolean }) {
  const ar = lang === 'ar'
  const { user, logout, refreshMe } = useAuth()
  const [checking, setChecking] = useState(false)

  const check = async () => {
    setChecking(true)
    try {
      await refreshMe()
    } finally {
      setChecking(false)
    }
  }

  const Icon = rejected ? XCircle : HourglassMedium
  const pendingCopy = {
    title: { ar: 'في انتظار الموافقة', en: 'Waiting for approval' },
    body: {
      ar: `أهلاً ${user?.fullName ?? ''}، طلب تسجيل ${user?.labNameAr ?? 'المعمل'} وصلنا. فريق دنت تاج هيتصل بيك قريب، وبعد الموافقة الفترة التجريبية المجانية (30 يوم) هتبدأ.`,
      en: `Thanks ${user?.fullName ?? ''}. We received the request for ${user?.labNameEn ?? 'your lab'}. Our team will call you soon; your 30-day free trial starts once approved.`,
    },
  }
  const rejectedCopy = {
    title: { ar: 'طلب التسجيل اترفض', en: 'Registration declined' },
    body: {
      ar: 'للأسف مقدرناش نوافق على تسجيل المعمل. لو عندك استفسار تواصل مع فريق دنت تاج.',
      en: 'We could not approve this lab. Contact the Denttag team if you have questions.',
    },
  }
  const copy = rejected ? rejectedCopy : pendingCopy
  return (
    <div dir={ar ? 'rtl' : 'ltr'} className="flex min-h-screen items-center justify-center p-4" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}>
      <div className="bento-card w-full max-w-lg space-y-4 rounded-3xl p-8 text-center">
        <div className="inline-flex items-center justify-center gap-2.5">
          <BrandMark size={42} />
          <span className="font-display text-xl font-extrabold"><BrandWordmark lang={lang} /></span>
        </div>
        <EmailVerifyLinkNotice lang={lang} />
        <EmailUnverifiedBanner lang={lang} />
        <Icon size={56} className="mx-auto" style={{ color: rejected ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)' }} />
        <h1 className="font-display text-2xl font-bold">{copy.title[lang]}</h1>
        <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
          {copy.body[lang]}
        </p>
        {!rejected && (
          <p className="rounded-xl px-3 py-2 text-xs leading-relaxed" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--ink-secondary)' }}>
            {ar
              ? 'وانت مستني: أكّد بريدك من الرسالة اللي بعتناها، وجهّز أسماء الدكاترة وأسعار التركيبات عشان تبدأ على طول.'
              : 'While you wait: confirm your email from the message we sent, and get your doctors and restoration prices ready so you can start straight away.'}
          </p>
        )}
        {rejected && user?.labRejectionReason && (
          <p className="rounded-xl px-3 py-2 text-sm font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
            {user.labRejectionReason}
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {!rejected && (
            <button type="button" disabled={checking} onClick={() => void check()} className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-50">
              <ArrowClockwise size={16} /> {ar ? 'اتأكد من الحالة' : 'Check status'}
            </button>
          )}
          <a href={WHATSAPP_HREF} target="_blank" rel="noreferrer" className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold">
            <WhatsappLogo size={16} /> {ar ? 'كلّمنا واتساب' : 'WhatsApp us'} <bdi dir="ltr" className="font-num">{SUPPORT_PHONE}</bdi>
          </a>
          <button type="button" onClick={() => void logout()} className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold">
            <SignOut size={16} /> {ar ? 'خروج' : 'Sign out'}
          </button>
        </div>
      </div>
    </div>
  )
}
