import {
  ArrowClockwise,
  CheckCircle,
  CurrencyDollar,
  FilePdf,
  PaperPlaneTilt,
  Printer,
  Prohibit,
  Receipt,
  SealCheck,
  ShieldCheck,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson, downloadAuthedFile } from '../api/client'
import {
  ETA_STATUS_META,
  EtaEnvironment,
  INVOICE_STATUS_META,
  InvoiceMode,
  InvoiceStatus,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  fmtDate,
  fmtMoney,
} from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

interface InvoiceSummaryDto {
  id: string
  invoiceNumber: string
  invoiceMode: number
  documentType: number
  doctorId: string
  doctorNameAr: string
  doctorNameEn: string
  issueDateUtc: string
  dueDateUtc: string
  status: number
  totalAmount: number
  paidAmount: number
  balanceDue: number
  lineCount: number
  etaStatus?: string | null
}

interface EtaConfigDto {
  environment: number
  hasCredentials: boolean
  maskedClientId: string
  posSerial?: string | null
  posOsVersion?: string | null
  defaultDocumentType: string
  isEnabled: boolean
}

interface EtaDocumentDto {
  id: string
  invoiceId: string
  invoiceNumber: string
  internalId: string
  documentType: string
  status: number
  submissionUuid?: string | null
  documentUuid?: string | null
  canonicalSha256Hex: string
  qrPayload?: string | null
  submittedAtUtc?: string | null
}

interface InvoicesViewProps {
  lang: Lang
  financeLocked: boolean
}

export function InvoicesView({ lang, financeLocked }: InvoicesViewProps) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'invoices' | 'eta'>('invoices')
  const [payTarget, setPayTarget] = useState<InvoiceSummaryDto | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<number>(PaymentMethod.InstaPay)
  const [payRef, setPayRef] = useState('')
  const [voidTarget, setVoidTarget] = useState<InvoiceSummaryDto | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  // ETA Config form
  const [etaEnv, setEtaEnv] = useState<number>(EtaEnvironment.PreProd)
  const [etaClientId, setEtaClientId] = useState('')
  const [etaClientSecret, setEtaClientSecret] = useState('')
  const [etaPosSerial, setEtaPosSerial] = useState('DENTERP-POS-01')
  const [etaDocType, setEtaDocType] = useState('I')
  const [etaEnabled, setEtaEnabled] = useState(false)

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 4000)
  }

  const invoicesQuery = useQuery({
    queryKey: ['invoices'],
    queryFn: () => authedJson<{ items: InvoiceSummaryDto[] }>('/api/v1/invoices?pageSize=100'),
  })

  const etaConfigQuery = useQuery({
    queryKey: ['eta-config'],
    queryFn: async () => {
      const cfg = await authedJson<EtaConfigDto>('/api/v1/eta/config')
      setEtaEnv(cfg.environment)
      setEtaPosSerial(cfg.posSerial ?? 'DENTERP-POS-01')
      setEtaDocType(cfg.defaultDocumentType)
      setEtaEnabled(cfg.isEnabled)
      return cfg
    },
    enabled: tab === 'eta',
  })

  const etaDocsQuery = useQuery({
    queryKey: ['eta-docs'],
    queryFn: () => authedJson<EtaDocumentDto[]>('/api/v1/eta/documents'),
    enabled: tab === 'eta',
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['invoices'] })
    void queryClient.invalidateQueries({ queryKey: ['eta-docs'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
    void queryClient.invalidateQueries({ queryKey: ['doctors'] })
  }

  const payMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/payments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: payTarget!.doctorId,
          amount: Number(payAmount),
          method: payMethod,
          referenceNumber: payRef.trim() || null,
          autoAllocateFifo: false,
          manualAllocations: [{ invoiceId: payTarget!.id, amount: Number(payAmount) }],
        }),
      }),
    onSuccess: () => {
      setPayTarget(null)
      setPayAmount('')
      setPayRef('')
      invalidate()
      showToast(lang === 'ar' ? 'تم تسجيل الدفعة وترحيل القيد المحاسبي بنجاح.' : 'Payment recorded and journal posted.')
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Payment error'),
  })

  const voidMutation = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/invoices/${voidTarget!.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason: voidReason.trim() }),
      }),
    onSuccess: () => {
      setVoidTarget(null)
      setVoidReason('')
      invalidate()
      showToast(lang === 'ar' ? 'تم إلغاء الفاتورة وعكس القيد المحاسبي وإتاحة الحالات للفوترة.' : 'Invoice voided and reversed cleanly.')
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Void failed'),
  })

  const saveEtaConfigMutation = useMutation({
    mutationFn: () =>
      authedJson<EtaConfigDto>('/api/v1/eta/config', {
        method: 'PUT',
        body: JSON.stringify({
          environment: etaEnv,
          clientId: etaClientId.trim() || null,
          clientSecret: etaClientSecret.trim() || null,
          posSerial: etaPosSerial.trim() || null,
          posOsVersion: 'Windows 11',
          defaultDocumentType: etaDocType,
          isEnabled: etaEnabled,
        }),
      }),
    onSuccess: () => {
      setEtaClientId('')
      setEtaClientSecret('')
      void queryClient.invalidateQueries({ queryKey: ['eta-config'] })
      showToast(lang === 'ar' ? 'تم حفظ وتشفير إعدادات الضرائب المصرية ETA.' : 'Encrypted Egypt ETA settings saved.')
    },
  })

  const submitEtaSandboxMutation = useMutation({
    mutationFn: async (invoiceId: string) => {
      const prep = await authedJson<{ canonicalSha256Hex: string }>(`/api/v1/eta/invoices/${invoiceId}/prepare-canonical`, {
        method: 'POST',
      })
      const sig = btoa(`DENTERP-PREPROD-SIG:${prep.canonicalSha256Hex}`)
      const submitted = await authedJson<EtaDocumentDto>(`/api/v1/eta/invoices/${invoiceId}/submit-signed`, {
        method: 'POST',
        body: JSON.stringify({ signatureBase64: sig, signatureType: 'I' }),
      })
      return submitted
    },
    onSuccess: (doc) => {
      invalidate()
      showToast(
        lang === 'ar'
          ? `تم تجهيز وإرسال الفاتورة ${doc.internalId} إلى ETA (${doc.submissionUuid}).`
          : `Submitted ${doc.internalId} to ETA (${doc.submissionUuid}).`,
      )
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'ETA error'),
  })

  const pollEtaStatusMutation = useMutation({
    mutationFn: (docId: string) => authedJson<EtaDocumentDto>(`/api/v1/eta/documents/${docId}/status`),
    onSuccess: (doc) => {
      invalidate()
      showToast(
        lang === 'ar'
          ? `تم تحديث حالة ETA للمستند ${doc.internalId}: ${(ETA_STATUS_META[doc.status] ?? ETA_STATUS_META[0]).ar}`
          : `ETA status refreshed for ${doc.internalId}: ${(ETA_STATUS_META[doc.status] ?? ETA_STATUS_META[0]).en}`,
      )
    },
  })

  const invoices = invoicesQuery.data?.items ?? []
  const etaDocs = etaDocsQuery.data ?? []

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          {toast}
        </div>
      )}

      {/* Top Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('invoices')}
          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
          style={{
            background: tab === 'invoices' ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
            color: tab === 'invoices' ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
          }}
        >
          <Receipt weight="duotone" size={16} />
          {lang === 'ar' ? `سجل الفواتير (${invoices.length})` : `Invoices Registry (${invoices.length})`}
        </button>
        <button
          type="button"
          onClick={() => setTab('eta')}
          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
          style={{
            background: tab === 'eta' ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
            color: tab === 'eta' ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
          }}
        >
          <SealCheck weight="duotone" size={16} />
          {lang === 'ar' ? 'الفاتورة الإلكترونية المصرية (ETA v1.0 / v1.2)' : 'Egypt ETA E-Invoicing (v1.0 / v1.2)'}
        </button>
      </div>

      {tab === 'invoices' ? (
        <SpotlightCard interactive={false} className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'رقم الفاتورة' : 'Invoice #'}</th>
                  <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'الدكتور' : 'Doctor'}</th>
                  <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'النوع / التاريخ' : 'Mode / Date'}</th>
                  <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                  <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'المتبقي' : 'Balance'}</th>
                  <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'إجراءات PDF / تحصيل / ETA' : 'PDF / Pay / ETA'}</th>
                </tr>
              </thead>
              <tbody>
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar' ? 'لا توجد فواتير صادرة بعد — أصدر فاتورة من شاشة الحالات أو الدكاترة.' : 'No invoices issued yet.'}
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => {
                    const st = INVOICE_STATUS_META[inv.status] ?? INVOICE_STATUS_META[1]
                    return (
                      <tr key={inv.id} className="border-b hover:bg-[var(--bg-surface-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                        <td className="px-4 py-3">
                          <bdi dir="ltr" className="font-mono-code font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                            {inv.invoiceNumber}
                          </bdi>
                          {inv.etaStatus && (
                            <span className="mt-0.5 block text-[10px] font-semibold" style={{ color: 'var(--semantic-success)' }}>
                              ETA: {inv.etaStatus}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold">{lang === 'ar' ? inv.doctorNameAr : inv.doctorNameEn}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-md px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                            {inv.invoiceMode === InvoiceMode.Consolidated
                              ? lang === 'ar'
                                ? `مجمّعة (${inv.lineCount})`
                                : `Consolidated (${inv.lineCount})`
                              : lang === 'ar'
                                ? 'حالة مفردة'
                                : 'Single Case'}
                          </span>
                          <p className="font-num mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            {fmtDate(inv.issueDateUtc)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                            {lang === 'ar' ? st.ar : st.en}
                          </span>
                        </td>
                        <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                          {fmtMoney(inv.totalAmount, lang)}
                        </td>
                        <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: inv.balanceDue > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
                          {fmtMoney(inv.balanceDue, lang)}
                        </td>
                        <td className="px-4 py-3 text-end">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              title="A4 Branded PDF"
                              onClick={() => void downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=a4&lang=${lang}`, `${inv.invoiceNumber}-A4.pdf`)}
                              className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                            >
                              <FilePdf weight="duotone" size={14} style={{ color: 'var(--accent-coral)' }} />
                              A4
                            </button>
                            <button
                              type="button"
                              title="Thermal 80mm PDF"
                              onClick={() => void downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=thermal80&lang=${lang}`, `${inv.invoiceNumber}-80mm.pdf`)}
                              className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                            >
                              <Printer weight="duotone" size={13} />
                              80mm
                            </button>
                            {inv.status !== InvoiceStatus.Voided && inv.balanceDue > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayTarget(inv)
                                  setPayAmount(String(inv.balanceDue))
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold text-white"
                                style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                              >
                                <CurrencyDollar weight="bold" size={12} />
                                {lang === 'ar' ? 'تحصيل' : 'Pay'}
                              </button>
                            )}
                            {inv.status !== InvoiceStatus.Voided && !inv.etaStatus && (
                              <button
                                type="button"
                                disabled={submitEtaSandboxMutation.isPending}
                                onClick={() => submitEtaSandboxMutation.mutate(inv.id)}
                                className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                                style={{ color: 'var(--brand-teal-ink)' }}
                              >
                                <PaperPlaneTilt weight="duotone" size={12} />
                                ETA
                              </button>
                            )}
                            {inv.status !== InvoiceStatus.Voided && inv.paidAmount === 0 && (
                              <button
                                type="button"
                                title={lang === 'ar' ? 'إلغاء الفاتورة' : 'Void Invoice'}
                                onClick={() => setVoidTarget(inv)}
                                className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                                style={{ color: 'var(--accent-coral-ink)' }}
                              >
                                <Prohibit weight="duotone" size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </SpotlightCard>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Encrypted ETA Config Panel */}
          <SpotlightCard interactive={false} className="p-5 lg:col-span-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
              <h3 className="font-display text-base font-bold">
                {lang === 'ar' ? 'إعدادات الربط مع مصلحة الضرائب (مشفّرة)' : 'Encrypted Egypt ETA Configuration'}
              </h3>
            </div>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar'
                ? 'يتم تشفير Client ID و Client Secret بتقنية DataProtection لكل معمل بشكل مستقل ولا تظهر أبداً في الواجهة.'
                : 'Client ID and Secret are encrypted per laboratory with ASP.NET Core Data Protection and never echoed back.'}
            </p>

            {etaConfigQuery.data?.hasCredentials && (
              <div className="rounded-xl px-3 py-2 text-xs font-semibold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                <CheckCircle weight="fill" size={14} className="inline me-1" />
                {lang === 'ar' ? `بيانات الربط محفوظة ومشفّرة (${etaConfigQuery.data.maskedClientId})` : `Credentials stored & encrypted (${etaConfigQuery.data.maskedClientId})`}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold">{lang === 'ar' ? 'البيئة' : 'Environment'}</label>
                <select value={etaEnv} onChange={(e) => setEtaEnv(Number(e.target.value))} className="w-full rounded-xl border px-3 py-2" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <option value={EtaEnvironment.PreProd}>PreProd (Sandbox)</option>
                  <option value={EtaEnvironment.Production}>Production (Live)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">{lang === 'ar' ? 'نوع المستند' : 'Default Doc'}</label>
                <select value={etaDocType} onChange={(e) => setEtaDocType(e.target.value)} className="w-full rounded-xl border px-3 py-2" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <option value="I">B2B e-Invoice v1.0 (I)</option>
                  <option value="R">B2C e-Receipt v1.2 (R)</option>
                </select>
              </div>
            </div>

            <input
              dir="ltr"
              value={etaClientId}
              onChange={(e) => setEtaClientId(e.target.value)}
              placeholder="ETA Client ID (leave blank to keep existing)"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              type="password"
              dir="ltr"
              value={etaClientSecret}
              onChange={(e) => setEtaClientSecret(e.target.value)}
              placeholder="ETA Client Secret"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              dir="ltr"
              value={etaPosSerial}
              onChange={(e) => setEtaPosSerial(e.target.value)}
              placeholder="POS Serial (for e-Receipt v1.2)"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={etaEnabled} onChange={(e) => setEtaEnabled(e.target.checked)} className="accent-[#3A7578]" />
              {lang === 'ar' ? 'تفعيل الإرسال الحي لبوابة ETA (يتطلب توكن USB عبر تطبيق الديسكتوب)' : 'Enable live ETA portal transmission (uses WPF USB e-Token signer)'}
            </label>
            <button
              type="button"
              disabled={saveEtaConfigMutation.isPending}
              onClick={() => saveEtaConfigMutation.mutate()}
              className="btn-coral w-full cursor-pointer rounded-xl py-2.5 text-xs font-bold"
            >
              {lang === 'ar' ? 'حفظ وتشفير الإعدادات' : 'Save Encrypted ETA Config'}
            </button>
          </SpotlightCard>

          {/* ETA Documents Audit Table */}
          <SpotlightCard interactive={false} className="p-5 lg:col-span-7 space-y-3">
            <h3 className="font-display text-base font-bold">
              {lang === 'ar' ? `سجل الفواتير المرسلة إلى ETA (${etaDocs.length})` : `ETA Submitted Documents (${etaDocs.length})`}
            </h3>
            {etaDocs.length === 0 ? (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'اضغط على زر ETA بجانب أي فاتورة لتجهيز الـ Canonical String وإرسالها.' : 'Click ETA on any invoice to prepare canonical JSON and submit.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {etaDocs.map((doc) => {
                  const meta = ETA_STATUS_META[doc.status] ?? ETA_STATUS_META[0]
                  return (
                    <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <bdi dir="ltr" className="font-mono-code font-bold">{doc.internalId}</bdi>
                          <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: meta.bg, color: meta.fg }}>
                            {lang === 'ar' ? meta.ar : meta.en}
                          </span>
                        </div>
                        <p dir="ltr" className="font-mono-code mt-1 truncate text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          UUID: {doc.documentUuid ?? '—'} · SHA256: {doc.canonicalSha256Hex.slice(0, 18)}…
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => pollEtaStatusMutation.mutate(doc.id)}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold"
                      >
                        <ArrowClockwise weight="bold" size={13} />
                        {lang === 'ar' ? 'تحديث الحالة' : 'Poll Status'}
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </SpotlightCard>
        </div>
      )}

      {/* Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setPayTarget(null)}>
          <div className="bento-card w-full max-w-md space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {lang === 'ar' ? `تحصيل دفعة — ${payTarget.invoiceNumber}` : `Record Payment — ${payTarget.invoiceNumber}`}
              </h3>
              <button type="button" onClick={() => setPayTarget(null)} className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl">
                <X weight="bold" size={14} />
              </button>
            </div>
            <input
              type="number"
              min={1}
              max={payTarget.balanceDue}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder={lang === 'ar' ? 'المبلغ المدفوع (ج.م)' : 'Amount (EGP)'}
              className="font-num w-full rounded-xl border px-3 py-2 text-sm font-bold"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(Number(e.target.value))}
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            >
              {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {lang === 'ar' ? v.ar : v.en}
                </option>
              ))}
            </select>
            <input
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder={lang === 'ar' ? 'رقم مرجع التحويل / InstaPay (اختياري)' : 'Reference # (optional)'}
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <button
              type="button"
              disabled={!Number(payAmount) || payMutation.isPending}
              onClick={() => payMutation.mutate()}
              className="btn-coral w-full cursor-pointer rounded-xl py-2.5 text-xs font-bold disabled:opacity-50"
            >
              {lang === 'ar' ? 'تأكيد التحصيل وترحيل القيد' : 'Confirm Payment'}
            </button>
          </div>
        </div>
      )}

      {/* Void Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setVoidTarget(null)}>
          <div className="bento-card w-full max-w-md space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-base font-bold">
              {lang === 'ar' ? `إلغاء الفاتورة ${voidTarget.invoiceNumber}` : `Void Invoice ${voidTarget.invoiceNumber}`}
            </h3>
            <input
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder={lang === 'ar' ? 'سبب الإلغاء...' : 'Void reason...'}
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setVoidTarget(null)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold">
                {lang === 'ar' ? 'تراجع' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={!voidReason.trim() || voidMutation.isPending}
                onClick={() => voidMutation.mutate()}
                className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {lang === 'ar' ? 'تأكيد الإلغاء' : 'Confirm Void'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
