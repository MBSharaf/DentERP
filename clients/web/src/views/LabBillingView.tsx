import {
  Bank,
  CheckCircle,
  Copy,
  Crown,
  Headset,
  Image as ImageIcon,
  Receipt,
  Wallet,
  X,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import {
  authedJson,
  fetchAuthedBlobUrl,
  type PaymentReceiptItem,
  type PlatformPaymentConfig,
} from '../api/client'
import { fmtDate, fmtMoney } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

interface LabBillingViewProps {
  lang: Lang
  onContactBillingSupport: (subject: string) => void
}

export function LabBillingView({ lang, onContactBillingSupport }: LabBillingViewProps) {
  const { user } = useAuth()
  const sub = user?.subscription
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<{ url: string; title: string; isPdf: boolean } | null>(null)

  const channelsQuery = useQuery({
    queryKey: ['lab-payment-channels'],
    queryFn: () => authedJson<PlatformPaymentConfig>('/api/v1/lab/subscription/payment-channels'),
  })

  const receiptsQuery = useQuery({
    queryKey: ['lab-my-receipts'],
    queryFn: () => authedJson<PaymentReceiptItem[]>('/api/v1/lab/subscription/my-receipts'),
  })

  const copyText = (key: string, val: string) => {
    void navigator.clipboard?.writeText(val)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  const openReceipt = async (r: PaymentReceiptItem) => {
    const url = await fetchAuthedBlobUrl(`/api/v1/lab/subscription/my-receipts/${r.id}/file`)
    if (url) {
      setPreviewUrl({
        url,
        title: `${r.planNameAr} — ${r.transferReference}`,
        isPdf: (r.receiptFileName ?? '').toLowerCase().endsWith('.pdf'),
      })
    }
  }

  const ch = channelsQuery.data
  const receipts = receiptsQuery.data ?? []
  const payments = sub?.paymentHistory ?? []

  return (
    <div className="space-y-4">
      {/* Header + Contact Billing Support CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Crown weight="duotone" size={24} style={{ color: 'var(--brand-teal-ink)' }} />
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold">
              {lang === 'ar' ? 'اشتراكي وسجل المدفوعات وإيصالات التحويل' : 'My Subscription, Receipts & Payments'}
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar'
                ? 'صفحة خاصة بصاحب المعمل فقط لمتابعة كل عمليات الدفع والإيصالات والتواصل مع الدعم عند أي استفسار'
                : 'Exclusive Lab Owner billing hub to review all transfer receipts, confirmed payments, and contact support'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onContactBillingSupport(
              lang === 'ar' ? 'استفسار أو مشكلة بخصوص عملية دفع الاشتراك' : 'Subscription Payment Support Inquiry',
            )
          }
          className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold"
        >
          <Headset weight="bold" size={15} />
          {lang === 'ar' ? 'تواصل مع الدعم الفني بخصوص الدفع' : 'Contact Billing Support'}
        </button>
      </div>

      {/* Company Payment Accounts Card */}
      {ch && (
        <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display flex items-center gap-1.5 text-sm font-bold">
              <Wallet weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
              {lang === 'ar' ? `حسابات التحويل الرسمية لشركة ${ch.companyNameAr}` : `Official Payment Channels (${ch.companyNameAr})`}
            </h3>
            <span className="rounded-full px-3 py-1 text-[10px] font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
              {ch.confirmationSlaAr}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
            {[
              { key: 'instapay', icon: Wallet, title: 'InstaPay (إنستاباي)', value: ch.instaPayHandle, sub: ch.instaPayAccountName },
              { key: 'vodafone', icon: Receipt, title: 'فودافون كاش / محفظة إلكترونية', value: ch.vodafoneCashNumber, sub: `واتساب التأكيد: ${ch.supportWhatsApp}` },
              { key: 'bank', icon: Bank, title: ch.bankName, value: ch.bankAccountNumber, sub: `IBAN: ${ch.bankIban}` },
            ].map((item) => (
              <div key={item.key} className="rounded-2xl border p-3.5 space-y-1.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    <item.icon weight="duotone" size={15} />
                    {item.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(item.key, item.value)}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold"
                  >
                    {copiedKey === item.key ? <CheckCircle size={12} style={{ color: 'var(--semantic-success)' }} /> : <Copy size={12} />}
                    {copiedKey === item.key ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}
                  </button>
                </div>
                <p dir="ltr" className="font-mono-code text-sm font-bold select-all">{item.value}</p>
                <p className="text-[10px] truncate" style={{ color: 'var(--ink-muted)' }}>{item.sub}</p>
              </div>
            ))}
          </div>
        </SpotlightCard>
      )}

      {/* Uploaded Transfer Receipts Tracker (Exclusive to LabOwner!) */}
      <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold">
            {lang === 'ar' ? `حالة إيصالات التحويل المرفوعة (${receipts.length})` : `Uploaded Transfer Receipts (${receipts.length})`}
          </h3>
        </div>
        {receipts.length === 0 ? (
          <p className="py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar'
              ? 'لم تقم برفع أي إيصالات تحويل بعد. اضغط "الباقات وتجديد الاشتراك" من الشريط العلوي لاختيار باقة ورفع إيصال التحويل.'
              : 'No transfer receipts uploaded yet.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {receipts.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-bold">
                    {r.planNameAr} · {r.paymentMethod} ·{' '}
                    <span dir="ltr" className="font-mono-code" style={{ color: 'var(--brand-teal-ink)' }}>{r.transferReference}</span>
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {fmtDate(r.createdAtUtc)}
                    {r.promoCode ? ` · كود خصم ${r.promoCode} (-${fmtMoney(r.discountAmountEgp, lang)})` : ''}
                  </p>
                  {r.reviewNotes && (
                    <p className="text-[11px] font-semibold" style={{ color: r.status === 'Rejected' ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
                      {lang === 'ar' ? `رد الإدارة: ${r.reviewNotes}` : `Admin Note: ${r.reviewNotes}`}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-num text-sm font-bold">{fmtMoney(r.finalAmountEgp, lang)}</span>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: r.status === 'Approved' ? 'var(--semantic-success-bg)' : r.status === 'Rejected' ? 'var(--bg-coral-tint)' : 'var(--semantic-warning-bg)',
                      color: r.status === 'Approved' ? 'var(--semantic-success)' : r.status === 'Rejected' ? 'var(--accent-coral-ink)' : 'var(--semantic-warning)',
                    }}
                  >
                    {r.status === 'Pending'
                      ? lang === 'ar' ? 'قيد المراجعة (5–10 دقائق)' : 'Pending (5–10m)'
                      : r.status === 'Approved'
                        ? lang === 'ar' ? 'معتمد ومفعّل' : 'Approved'
                        : lang === 'ar' ? 'مرفوض' : 'Rejected'}
                  </span>
                  {r.hasReceiptImage && (
                    <button
                      type="button"
                      onClick={() => void openReceipt(r)}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold"
                      style={{ color: 'var(--brand-teal-ink)' }}
                    >
                      <ImageIcon size={13} /> {lang === 'ar' ? 'عرض الإيصال' : 'View'}
                    </button>
                  )}
                  {r.status === 'Rejected' && (
                    <button
                      type="button"
                      onClick={() => onContactBillingSupport(`مراجعة رفض الإيصال رقم ${r.transferReference}`)}
                      className="btn-surface cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold"
                      style={{ color: 'var(--accent-coral-ink)' }}
                    >
                      {lang === 'ar' ? 'مراسلة الدعم' : 'Contact Support'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SpotlightCard>

      {/* Confirmed Subscription Payments Ledger */}
      <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-3">
        <h3 className="font-display text-sm font-bold">
          {lang === 'ar' ? `سجل المدفوعات المعتمدة (${payments.length})` : `Confirmed Payments History (${payments.length})`}
        </h3>
        {payments.length === 0 ? (
          <p className="py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'لا توجد مدفوعات مؤكدة بعد — أنت حالياً في الفترة التجريبية.' : 'No confirmed payments yet.'}
          </p>
        ) : (
          <div className="space-y-2">
            {payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 text-xs"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <div>
                  <p className="font-bold">
                    {p.planNameAr}{' '}
                    {p.wasEarlyRenewal && (
                      <span className="rounded-full px-2 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                        {lang === 'ar' ? 'دفع مبكر' : 'Early Renewal'}
                      </span>
                    )}
                  </p>
                  <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {fmtDate(p.periodStartsAtUtc)} → {fmtDate(p.periodEndsAtUtc)} · {p.paymentMethod} ({p.referenceNumber})
                  </p>
                </div>
                <p className="font-num text-sm font-bold" style={{ color: 'var(--semantic-success)' }}>
                  {fmtMoney(p.amountEgp, lang)}
                </p>
              </div>
            ))}
          </div>
        )}
      </SpotlightCard>

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => {
            URL.revokeObjectURL(previewUrl.url)
            setPreviewUrl(null)
          }}
        >
          <div className="bento-card w-full max-w-2xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold">{previewUrl.title}</p>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl.url)
                  setPreviewUrl(null)
                }}
                className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
              >
                <X size={15} />
              </button>
            </div>
            {previewUrl.isPdf ? (
              <iframe title={previewUrl.title} src={previewUrl.url} className="h-[65vh] w-full rounded-xl border" />
            ) : (
              <img src={previewUrl.url} alt={previewUrl.title} className="max-h-[70vh] w-full rounded-xl object-contain" />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
