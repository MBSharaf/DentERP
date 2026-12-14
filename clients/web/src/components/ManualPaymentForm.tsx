import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson, type CheckoutStatus, type PagedResult, type PaymentMethodName } from '../api/client'
import { fmtPrice, pickLang } from '../api/enums'
import { PAYMENT_PHONE } from '../content/legalDocs'
import { MY_PAYMENTS_KEY } from '../lib/checkoutStatus'
import type { Lang } from '../i18n/translations'
import { CheckCircle, Copy, DeviceMobile, HourglassHigh, PaperPlaneTilt, WarningCircle } from './icons'

/** Matches the server: a transaction number shorter than this is rejected. */
const MIN_REFERENCE_LENGTH = 3
const MAX_REFERENCE_LENGTH = 60
const MAX_PHONE_LENGTH = 30
const COPIED_FEEDBACK_MS = 2000

interface ManualPaymentFormProps {
  lang: Lang
  planCode: string
  planName: string
  promoCode: string | null
  amountEgp: number
}

const METHODS: { value: PaymentMethodName; ar: string; en: string; fr: string; hintAr: string; hintEn: string }[] = [
  {
    value: 'InstaPay',
    ar: 'إنستا باي',
    en: 'InstaPay',
    fr: 'InstaPay',
    hintAr: 'من تطبيق إنستا باي: تحويل لرقم موبايل',
    hintEn: 'In the InstaPay app: send to a mobile number',
  },
  {
    value: 'Wallet',
    ar: 'محفظة موبايل',
    en: 'Mobile wallet',
    fr: 'Portefeuille mobile',
    hintAr: 'فودافون كاش أو اتصالات كاش أو أورانج كاش أو وي باي',
    hintEn: 'Vodafone Cash, Etisalat Cash, Orange Cash or WE Pay',
  },
]

/** The lab sends the package price by InstaPay or wallet, then reports the transaction number for the platform to confirm. */
export function ManualPaymentForm({ lang, planCode, planName, promoCode, amountEgp }: ManualPaymentFormProps) {
  const t = (ar: string, en: string, fr?: string) => pickLang(lang, ar, en, fr ?? en)
  const queryClient = useQueryClient()
  const [method, setMethod] = useState<PaymentMethodName>('InstaPay')
  const [reference, setReference] = useState('')
  const [senderPhone, setSenderPhone] = useState('')
  const [copied, setCopied] = useState(false)

  const latest = useQuery({
    queryKey: [...MY_PAYMENTS_KEY, 'latest'],
    queryFn: () => authedJson<PagedResult<CheckoutStatus>>('/api/v1/lab/subscription/payments?pageSize=1'),
  })
  const pending = latest.data?.items[0]?.status === 'Pending' ? latest.data.items[0] : null

  const submit = useMutation({
    mutationFn: () =>
      authedJson<CheckoutStatus>('/api/v1/lab/subscription/payments', {
        method: 'POST',
        body: JSON.stringify({
          planCode,
          promoCode,
          method,
          transferReference: reference.trim(),
          senderPhone: senderPhone.trim() || null,
        }),
      }),
    onSuccess: async () => {
      setReference('')
      setSenderPhone('')
      await queryClient.invalidateQueries({ queryKey: MY_PAYMENTS_KEY })
    },
  })

  const copyNumber = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT_PHONE)
      setCopied(true)
      window.setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS)
    } catch {
      setCopied(false)
    }
  }

  if (pending) {
    return (
      <div
        role="status"
        className="space-y-1.5 rounded-2xl border p-4 text-xs leading-6"
        style={{ backgroundColor: 'var(--semantic-warning-bg)', borderColor: 'var(--semantic-warning)' }}
      >
        <p className="flex items-center gap-1.5 font-bold">
          <HourglassHigh size={16} />
          {t('دفعتك تحت المراجعة', 'Your payment is under review', 'Paiement en cours de vérification')}
        </p>
        <p style={{ color: 'var(--ink-secondary)' }}>
          {t(
            `بنراجع تحويل ${fmtPrice(pending.amountEgp, lang)} (رقم العملية ${pending.transferReference}) لـ «${pending.planNameAr}». أول ما نأكده الباقة هتتفعّل وهيوصلك إشعار.`,
            `We are checking your ${fmtPrice(pending.amountEgp, lang)} transfer (reference ${pending.transferReference}) for "${pending.planNameAr}". The package activates as soon as we confirm it, and you will get a notification.`,
          )}
        </p>
      </div>
    )
  }

  const canSubmit = reference.trim().length >= MIN_REFERENCE_LENGTH && !submit.isPending
  const inputClass = 'w-full rounded-xl border px-3 py-2 text-sm focus:border-[var(--brand-teal)]'
  const inputStyle = { backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }

  return (
    <form
      className="space-y-3 rounded-2xl border p-4"
      style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)' }}
      onSubmit={(e) => {
        e.preventDefault()
        if (canSubmit) submit.mutate()
      }}
    >
      <div className="space-y-1">
        <p className="text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
          {t(
            `1. حوّل ${fmtPrice(amountEgp, lang)} لـ «${planName}» على الرقم ده:`,
            `1. Send ${fmtPrice(amountEgp, lang)} for "${planName}" to this number:`,
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span dir="ltr" className="font-num rounded-xl border px-3 py-1.5 text-base font-extrabold tracking-wide" style={inputStyle}>
            {PAYMENT_PHONE}
          </span>
          <button
            type="button"
            onClick={() => void copyNumber()}
            className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
          >
            {copied ? <CheckCircle size={14} /> : <Copy size={14} />}
            {copied ? t('اتنسخ', 'Copied', 'Copié') : t('انسخ الرقم', 'Copy number', 'Copier')}
          </button>
        </div>
      </div>

      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
          {t('2. حوّلت إزاي؟', '2. How did you send it?', '2. Comment avez-vous payé ?')}
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {METHODS.map((m) => {
            const selected = method === m.value
            return (
              <label
                key={m.value}
                className="flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-surface-solid)',
                  borderColor: selected ? 'var(--brand-teal)' : 'var(--border-hairline)',
                  boxShadow: selected ? '0 0 0 1px var(--brand-teal)' : undefined,
                }}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value={m.value}
                  checked={selected}
                  onChange={() => setMethod(m.value)}
                  className="mt-1"
                />
                <span>
                  <span className="block font-bold">{pickLang(lang, m.ar, m.en, m.fr)}</span>
                  <span className="block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar' ? m.hintAr : m.hintEn}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-bold">
          <span>{t('3. رقم العملية', '3. Transaction number', '3. Numéro de transaction')}</span>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            required
            minLength={MIN_REFERENCE_LENGTH}
            maxLength={MAX_REFERENCE_LENGTH}
            dir="ltr"
            autoComplete="off"
            placeholder="123456789"
            className={`${inputClass} font-num`}
            style={inputStyle}
          />
        </label>
        <label className="space-y-1 text-xs font-bold">
          <span>{t('الرقم اللي حوّلت منه (اختياري)', 'Number you sent from (optional)', 'Numéro d’envoi (facultatif)')}</span>
          <input
            value={senderPhone}
            onChange={(e) => setSenderPhone(e.target.value)}
            maxLength={MAX_PHONE_LENGTH}
            dir="ltr"
            inputMode="tel"
            autoComplete="tel"
            placeholder="01xxxxxxxxx"
            className={`${inputClass} font-num`}
            style={inputStyle}
          />
        </label>
      </div>

      <p className="flex items-start gap-1.5 text-[11px] leading-5" style={{ color: 'var(--ink-secondary)' }}>
        <DeviceMobile size={14} className="mt-0.5 shrink-0" />
        {t(
          'هنراجع التحويل على الموبايل ونفعّل الباقة في نفس اليوم في مواعيد العمل. لو دفعت قبل ما اشتراكك يخلص، المدة الجديدة بتتضاف بعد الحالية.',
          'We check the transfer and activate the package the same day during working hours. Paying early adds the new period after the current one.',
        )}
      </p>

      <button
        type="submit"
        disabled={!canSubmit}
        className="btn-coral inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold disabled:opacity-50"
      >
        <PaperPlaneTilt size={16} />
        {submit.isPending ? t('بنبعت...', 'Sending...', 'Envoi...') : t('ابعت بيانات التحويل', 'Send transfer details', 'Envoyer')}
      </button>

      {submit.isError && (
        <div
          role="alert"
          className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold leading-6"
          style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)', color: 'var(--accent-coral-ink)' }}
        >
          <WarningCircle size={15} className="inline me-1.5" />
          {submit.error instanceof Error ? submit.error.message : t('مقدرناش نبعت البيانات، جرّب تاني.', 'Could not send, try again.')}
        </div>
      )}
    </form>
  )
}
