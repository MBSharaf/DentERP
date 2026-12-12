import {
  CurrencyDollar,
  FilePdf,
  FileXls,
  MagnifyingGlass,
  Printer,
  Prohibit,
  Receipt,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedJson, downloadAuthedFile } from '../api/client'
import {
  INVOICE_STATUS_META,
  InvoiceMode,
  InvoiceStatus,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  fmtDate,
  fmtMoney,
} from '../api/enums'
import { PaginationBar } from '../components/PaginationBar'
import { ListRowsSkeleton } from '../components/Skeleton'
import { SpotlightCard } from '../components/SpotlightCard'
import { useDebounce } from '../hooks/useDebounce'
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
}

interface InvoicesViewProps {
  lang: Lang
  financeLocked: boolean
}

export function InvoicesView({ lang, financeLocked }: InvoicesViewProps) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 280)
  const [page, setPage] = useState(1)
  const INVOICES_PAGE_SIZE = 25
  const [modeFilter, setModeFilter] = useState<'all' | 'consolidated' | 'single'>('all')

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])
  const [payTarget, setPayTarget] = useState<InvoiceSummaryDto | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<number>(PaymentMethod.InstaPay)
  const [payRef, setPayRef] = useState('')
  const [voidTarget, setVoidTarget] = useState<InvoiceSummaryDto | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 4000)
  }

  const invoicesQuery = useQuery({
    queryKey: ['invoices', page, debouncedSearch],
    queryFn: () =>
      authedJson<{ items: InvoiceSummaryDto[]; totalCount: number }>(
        `/api/v1/invoices?page=${page}&pageSize=${INVOICES_PAGE_SIZE}${debouncedSearch.trim() ? `&q=${encodeURIComponent(debouncedSearch.trim())}` : ''}`,
      ),
    placeholderData: (prev) => prev,
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['invoices'] })
    void queryClient.invalidateQueries({ queryKey: ['doctor-invoices'] })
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

  const allInvoices = invoicesQuery.data?.items ?? []
  const invoices = allInvoices.filter((inv) => {
    if (modeFilter === 'consolidated') return inv.invoiceMode === InvoiceMode.Consolidated
    if (modeFilter === 'single') return inv.invoiceMode === InvoiceMode.SingleCase
    return true
  })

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

      {/* Search & Mode Filter Header */}
      <SpotlightCard interactive={false} className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Receipt weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
            <h2 className="font-display text-base font-bold">
              {lang === 'ar' ? `سجل الفواتير الصادرة (${invoices.length})` : `Issued Invoices Registry (${invoices.length})`}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex min-w-[200px] items-center gap-2 rounded-xl border px-3 py-1.5"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            >
              <MagnifyingGlass weight="duotone" size={14} style={{ color: 'var(--ink-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'بحث برقم الفاتورة أو الدكتور...' : 'Search invoice # or doctor...'}
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>

            {(
              [
                ['all', lang === 'ar' ? 'الكل' : 'All'],
                ['consolidated', lang === 'ar' ? 'مجمّعة' : 'Consolidated'],
                ['single', lang === 'ar' ? 'منفردة' : 'Single'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setModeFilter(k)}
                className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition"
                style={{
                  background: modeFilter === k ? 'var(--nav-active-bg)' : 'var(--bg-surface-2)',
                  color: modeFilter === k ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                }}
              >
                {lbl}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void downloadAuthedFile('/api/v1/invoices/export-excel', `Denttag-Invoices-${new Date().toISOString().slice(0, 10)}.xlsx`)}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
              style={{ color: 'var(--semantic-success)' }}
            >
              <FileXls weight="duotone" size={16} />
              {lang === 'ar' ? 'تصدير Excel' : 'Export Excel'}
            </button>
          </div>
        </div>
      </SpotlightCard>

      {/* Mobile Native Invoices Cards (<md) */}
      <div className="space-y-3 md:hidden">
        {invoicesQuery.isLoading ? (
          <ListRowsSkeleton rows={5} />
        ) : invoices.length === 0 ? (
          <SpotlightCard interactive={false} className="p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'لا توجد فواتير صادرة بعد.' : 'No invoices issued yet.'}
          </SpotlightCard>
        ) : (
          invoices.map((inv) => {
            const st = INVOICE_STATUS_META[inv.status] ?? INVOICE_STATUS_META[1]
            return (
              <SpotlightCard key={inv.id} interactive={false} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <bdi dir="ltr" className="font-mono-code text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                      {inv.invoiceNumber}
                    </bdi>
                    <p className="mt-0.5 text-sm font-bold">{inv.doctorNameAr}</p>
                    <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {inv.invoiceMode === InvoiceMode.Consolidated
                        ? lang === 'ar'
                          ? `مجمّعة (${inv.lineCount})`
                          : `Consolidated (${inv.lineCount})`
                        : lang === 'ar'
                          ? 'حالة مفردة'
                          : 'Single Case'}{' '}
                      · {fmtDate(inv.issueDateUtc)}
                    </p>
                  </div>
                  <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                    {lang === 'ar' ? st.ar : st.en}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border p-2.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <div>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'الإجمالي' : 'Total'}</p>
                    <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(inv.totalAmount, lang)}</p>
                  </div>
                  <div>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'المتبقي' : 'Balance'}</p>
                    <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: inv.balanceDue > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
                      {fmtMoney(inv.balanceDue, lang)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=thermal80&lang=${lang}`, `${inv.invoiceNumber}-80mm.pdf`)}
                    className="btn-coral inline-flex flex-1 justify-center cursor-pointer items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-bold"
                  >
                    <Printer weight="duotone" size={14} /> {lang === 'ar' ? 'إيصال 80mm' : '80mm Slip'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=a4&lang=${lang}`, `${inv.invoiceNumber}-A4.pdf`)}
                    className="btn-surface inline-flex flex-1 justify-center cursor-pointer items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-bold"
                  >
                    <FilePdf weight="duotone" size={14} style={{ color: 'var(--accent-coral)' }} /> A4 PDF
                  </button>
                  {inv.status !== InvoiceStatus.Voided && inv.balanceDue > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayTarget(inv)
                        setPayAmount(String(inv.balanceDue))
                      }}
                      className="inline-flex flex-1 justify-center cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-[11px] font-bold text-white"
                      style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                    >
                      <CurrencyDollar weight="bold" size={13} /> {lang === 'ar' ? 'تحصيل' : 'Pay'}
                    </button>
                  )}
                </div>
              </SpotlightCard>
            )
          })
        )}
      </div>

      {/* Desktop / Tablet Invoices Table (md+) */}
      <SpotlightCard interactive={false} className="hidden overflow-hidden md:block">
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
                <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'تحميل PDF / تحصيل' : 'PDF / Pay'}</th>
              </tr>
            </thead>
            <tbody>
              {invoicesQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="p-4">
                    <ListRowsSkeleton rows={5} />
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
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
                      </td>
                      <td className="px-4 py-3 font-semibold">{inv.doctorNameAr}</td>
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
                            title={lang === 'ar' ? 'فاتورة / إيصال تسليم للدكتور (80mm حراري)' : 'Thermal 80mm Doctor Delivery Slip'}
                            onClick={() => void downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=thermal80&lang=${lang}`, `${inv.invoiceNumber}-80mm.pdf`)}
                            className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                          >
                            <Printer weight="duotone" size={13} />
                            {lang === 'ar' ? '80mm للدكتور' : '80mm Slip'}
                          </button>
                          <button
                            type="button"
                            title="A4 Branded PDF"
                            onClick={() => void downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=a4&lang=${lang}`, `${inv.invoiceNumber}-A4.pdf`)}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                          >
                            <FilePdf weight="duotone" size={14} style={{ color: 'var(--accent-coral)' }} />
                            A4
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

      <PaginationBar
        lang={lang}
        page={page}
        pageSize={INVOICES_PAGE_SIZE}
        totalCount={invoicesQuery.data?.totalCount ?? invoices.length}
        onPageChange={setPage}
        isFetching={invoicesQuery.isFetching}
      />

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
