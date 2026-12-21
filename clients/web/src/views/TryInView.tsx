import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { openCaseReceipt } from '../api/documents'
import { fmtDate, pickLang } from '../api/enums'
import {
  ArrowCounterClockwise,
  CheckCircle,
  Clock,
  MagnifyingGlass,
  MapPin,
  Plus,
  Printer,
  Truck,
} from '../components/icons'
import { PaginationBar } from '../components/PaginationBar'
import { ListRowsSkeleton } from '../components/Skeleton'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { useDebounce } from '../hooks/useDebounce'
import type { Lang } from '../i18n/translations'
import { useResettablePage } from '../hooks/useResettablePage'

interface TryInLogDto {
  id: string
  attemptNumber: number
  sentAtUtc: string
  returnedAtUtc?: string | null
  approvedAfterTryIn: boolean
  sentByName: string
  returnedByName?: string | null
  doctorFeedback?: string | null
  notes?: string | null
}

interface CaseTryInRowDto {
  caseId: string
  caseNumber: string
  doctorId: string
  doctorCode: string
  doctorNameAr: string
  doctorNameEn: string
  doctorPhone: string
  clinicName?: string | null
  clinicAddress?: string | null
  patientName: string
  primaryServiceAr: string
  primaryServiceEn: string
  toothNumbersSummary: string
  totalUnits: number
  primaryShade: string
  caseStatus: number
  tryInStatus: number
  tryInSentAtUtc?: string | null
  tryInReturnedAtUtc?: string | null
  tryInCount: number
  tryInNotes?: string | null
  dueDateUtc: string
  logs: TryInLogDto[]
}

interface TryInDashboardDto {
  totalTryInCases: number
  outAtClinicCount: number
  returnedToLabCount: number
  approvedCount: number
  items: {
    items: CaseTryInRowDto[]
    totalCount: number
    page: number
    pageSize: number
  }
}

interface ActiveCaseOption {
  id: string
  caseNumber: string
  doctorCode?: string | null
  doctorNameAr: string
  patientName: string
  primaryServiceAr: string
  tryInStatus?: number
}

const TRY_IN_META: Record<number, { ar: string; en: string; fr: string; bg: string; fg: string }> = {
  0: { ar: 'بروفة / تصميم', en: 'Mockup / Pending', fr: 'Essai prévu', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-secondary)' },
  1: { ar: 'خرجت بروفة (عند الدكتور)', en: 'Out for Try-In', fr: 'En essai (Cabinet)', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  2: { ar: 'رجعت للمعمل', en: 'Returned to Lab', fr: 'Retourné au labo', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
  3: { ar: 'معتمدة بعد البروفة', en: 'Approved After Try-In', fr: 'Approuvé après essai', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
}

export function TryInView({ lang, onOpenCase }: { lang: Lang; onOpenCase: (caseId: string) => void }) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 280)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const PAGE_SIZE = 25
  const [toast, setToast] = useState<string | null>(null)

  // Send out for Try-In modal
  const [sendOpen, setSendOpen] = useState(false)
  const [casePickerSearch, setCasePickerSearch] = useState('')
  const debouncedCaseSearch = useDebounce(casePickerSearch, 250)
  const [selectedCaseId, setSelectedCaseId] = useState('')
  const [sendDate, setSendDate] = useState(() => fmtDate(new Date().toISOString()))
  const [sendNotes, setSendNotes] = useState('')

  // Return from Try-In modal
  const [returnTarget, setReturnTarget] = useState<CaseTryInRowDto | null>(null)
  const [returnDate, setReturnDate] = useState(() => fmtDate(new Date().toISOString()))
  const [returnApproved, setReturnApproved] = useState(true)
  const [returnFeedback, setReturnFeedback] = useState('')
  const [returnNotes, setReturnNotes] = useState('')

  // Any change to these filters starts again from the first page.
  const [page, setPage] = useResettablePage(JSON.stringify([debouncedSearch, statusFilter]))

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 4000)
  }

  const tryInsQuery = useQuery({
    queryKey: ['try-ins', page, debouncedSearch, statusFilter],
    queryFn: () => {
      const p = new URLSearchParams()
      p.set('page', String(page))
      p.set('pageSize', String(PAGE_SIZE))
      if (debouncedSearch.trim()) p.set('q', debouncedSearch.trim())
      if (statusFilter !== 'all') p.set('status', statusFilter)
      return authedJson<TryInDashboardDto>(`/api/v1/cases/try-ins?${p.toString()}`)
    },
    placeholderData: (prev) => prev,
  })

  const activeCasesQuery = useQuery({
    queryKey: ['cases-for-try-in-picker', debouncedCaseSearch],
    queryFn: () =>
      authedJson<{ items: ActiveCaseOption[] }>(
        `/api/v1/cases?pageSize=40${debouncedCaseSearch.trim() ? `&q=${encodeURIComponent(debouncedCaseSearch.trim())}` : ''}`,
      ),
    enabled: sendOpen,
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['try-ins'] })
    void queryClient.invalidateQueries({ queryKey: ['cases'] })
    void queryClient.invalidateQueries({ queryKey: ['case-detail'] })
  }

  const sendMutation = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/cases/${selectedCaseId}/try-in/send`, {
        method: 'POST',
        body: JSON.stringify({
          sentAtUtc: new Date(`${sendDate}T12:00:00Z`).toISOString(),
          notes: sendNotes.trim() || null,
        }),
      }),
    onSuccess: () => {
      setSendOpen(false)
      setSelectedCaseId('')
      setSendNotes('')
      invalidate()
      showToast(pickLang(lang, 'تم تسجيل خروج الحالة للبروفة (Try-In) ✓', 'Case marked as sent for Try-In ✓', 'Cas envoyé en essayage ✓'))
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Error'),
  })

  const returnMutation = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/cases/${returnTarget!.caseId}/try-in/return`, {
        method: 'POST',
        body: JSON.stringify({
          returnedAtUtc: new Date(`${returnDate}T12:00:00Z`).toISOString(),
          approvedAfterTryIn: returnApproved,
          doctorFeedback: returnFeedback.trim() || null,
          notes: returnNotes.trim() || null,
        }),
      }),
    onSuccess: () => {
      setReturnTarget(null)
      setReturnFeedback('')
      setReturnNotes('')
      invalidate()
      showToast(pickLang(lang, 'تم تسجيل رجوع الحالة للمعمل من البروفة ✓', 'Case return from Try-In recorded ✓', 'Retour au laboratoire enregistré ✓'))
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Error'),
  })

  const dash = tryInsQuery.data
  const rows = dash?.items.items ?? []

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-bold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          {toast}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'إجمالي حالات البروفة', 'Total Try-In Cases', 'Total Essayages')}
          </p>
          <p className="font-num mt-1 text-2xl font-extrabold">{dash?.totalTryInCases ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>
            {pickLang(lang, 'خرجت بروفة (عند الدكتور)', 'Out at Clinic', 'Au cabinet')}
          </p>
          <p className="font-num mt-1 text-2xl font-extrabold" style={{ color: 'var(--accent-coral-ink)' }}>
            {dash?.outAtClinicCount ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold" style={{ color: 'var(--brand-teal-ink)' }}>
            {pickLang(lang, 'رجعت للمعمل', 'Returned to Lab', 'Retournés au labo')}
          </p>
          <p className="font-num mt-1 text-2xl font-extrabold" style={{ color: 'var(--brand-teal-ink)' }}>
            {dash?.returnedToLabCount ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold" style={{ color: 'var(--semantic-success)' }}>
            {pickLang(lang, 'معتمدة بعد البروفة', 'Approved After Try-In', 'Approuvés')}
          </p>
          <p className="font-num mt-1 text-2xl font-extrabold" style={{ color: 'var(--semantic-success)' }}>
            {dash?.approvedCount ?? 0}
          </p>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex min-w-[230px] items-center gap-2 rounded-xl border px-3 py-1.5"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            >
              <MagnifyingGlass size={14} style={{ color: 'var(--ink-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={pickLang(lang, 'بحث بكود الدكتور أو رقم الحالة أو المريض...', 'Search doctor code, case #, patient...', 'Rechercher code, cas, patient...')}
                className="w-full bg-transparent text-xs"
              />
            </div>

            {(
              [
                ['all', pickLang(lang, 'الكل', 'All', 'Tous')],
                ['1', pickLang(lang, 'عند الدكتور', 'Out at Clinic', 'Au cabinet')],
                ['2', pickLang(lang, 'رجعت للمعمل', 'Returned', 'Retournés')],
                ['3', pickLang(lang, 'معتمدة', 'Approved', 'Approuvés')],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition"
                style={{
                  background: statusFilter === k ? 'var(--nav-active-bg)' : 'var(--bg-surface-2)',
                  color: statusFilter === k ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                }}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setSendDate(fmtDate(new Date().toISOString()))
              setSendNotes('')
              setSelectedCaseId('')
              setSendOpen(true)
            }}
            className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
          >
            <Plus size={15} />
            {pickLang(lang, 'إرسال حالة للبروفة (Try-In)', 'Send Case for Try-In', 'Envoyer en Try-In')}
          </button>
        </div>
      </Card>

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {tryInsQuery.isLoading ? (
          <ListRowsSkeleton rows={4} />
        ) : rows.length === 0 ? (
          <Card className="p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'لا توجد حالات بروفة مسجلة حالياً.', 'No Try-In cases recorded yet.', 'Aucun essayage enregistré.')}
          </Card>
        ) : (
          rows.map((r) => {
            const st = TRY_IN_META[r.tryInStatus] ?? TRY_IN_META[0]
            return (
              <Card key={r.caseId} className="space-y-2.5 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => onOpenCase(r.caseId)}
                      className="font-mono-code cursor-pointer font-bold hover:underline"
                      style={{ color: 'var(--brand-teal-ink)' }}
                    >
                      {r.caseNumber}
                    </button>
                    <p className="mt-0.5 text-sm font-bold">{r.patientName}</p>
                    <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {r.doctorCode ? `[${r.doctorCode}] ` : ''}
                      {r.doctorNameAr}
                      {r.clinicName ? ` · ${r.clinicName}` : ''}
                    </p>
                  </div>
                  <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                    {pickLang(lang, st.ar, st.en, st.fr)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border p-2 text-[11px]" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <div>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'تاريخ خروج البروفة', 'Sent Out', 'Envoyé')}</p>
                    <p className="font-num font-bold">{r.tryInSentAtUtc ? fmtDate(r.tryInSentAtUtc) : '—'}</p>
                  </div>
                  <div>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'تاريخ الرجوع للمعمل', 'Returned to Lab', 'Retour labo')}</p>
                    <p className="font-num font-bold" style={{ color: r.tryInReturnedAtUtc ? 'var(--brand-teal-ink)' : 'var(--accent-coral-ink)' }}>
                      {r.tryInReturnedAtUtc ? fmtDate(r.tryInReturnedAtUtc) : pickLang(lang, 'لم ترجع بعد', 'Pending', 'En attente')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {r.tryInStatus === 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setReturnTarget(r)
                        setReturnDate(fmtDate(new Date().toISOString()))
                        setReturnApproved(true)
                        setReturnFeedback('')
                        setReturnNotes('')
                      }}
                      className="btn-coral flex-1 cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-bold"
                    >
                      {pickLang(lang, 'تسجيل رجوع للمعمل', 'Record Return', 'Enregistrer retour')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void openCaseReceipt(r.caseId, lang)}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                    style={{ color: 'var(--brand-teal-ink)' }}
                  >
                    <Printer size={13} /> {pickLang(lang, 'الإيصال', 'Receipt', 'Reçu')}
                  </button>
                </div>
              </Card>
            )
          })
        )}
      </div>

      {/* Desktop Table */}
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'الحالة والمريض', 'Case & Patient', 'Cas & Patient')}</th>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'الدكتور والعيادة', 'Doctor & Clinic', 'Praticien & Cabinet')}</th>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'التركيبة', 'Restoration', 'Prothèse')}</th>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'حالة البروفة', 'Try-In Status', 'Statut')}</th>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'تاريخ الخروج', 'Sent Date', 'Date sortie')}</th>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'تاريخ الرجوع للمعمل', 'Return Date', 'Date retour')}</th>
                <th className="px-4 py-3 text-end font-bold">{pickLang(lang, 'إجراءات', 'Actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {tryInsQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="p-4">
                    <ListRowsSkeleton rows={5} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center" style={{ color: 'var(--ink-muted)' }}>
                    {pickLang(lang, 'لا توجد حالات بروفة مسجلة بعد — اضغط «إرسال حالة للبروفة» للبدء.', 'No Try-In cases recorded yet.', 'Aucun essayage enregistré.')}
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const st = TRY_IN_META[r.tryInStatus] ?? TRY_IN_META[0]
                  return (
                    <tr key={r.caseId} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenCase(r.caseId)}
                          className="font-mono-code cursor-pointer font-bold hover:underline"
                          style={{ color: 'var(--brand-teal-ink)' }}
                        >
                          {r.caseNumber}
                        </button>
                        <p className="font-bold">{r.patientName}</p>
                        {r.tryInCount > 0 && (
                          <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            {pickLang(lang, `بروفة رقم #${r.tryInCount}`, `Attempt #${r.tryInCount}`, `Essai #${r.tryInCount}`)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {r.doctorCode && (
                            <span
                              className="font-mono-code rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                              style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--brand-teal-ink)' }}
                            >
                              {r.doctorCode}
                            </span>
                          )}
                          <span className="font-bold">{lang === 'ar' ? r.doctorNameAr : r.doctorNameEn || r.doctorNameAr}</span>
                        </div>
                        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{r.doctorPhone}</p>
                        {(r.clinicName || r.clinicAddress) && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            <MapPin size={11} />
                            {[r.clinicName, r.clinicAddress].filter(Boolean).join(' — ')}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{lang === 'ar' ? r.primaryServiceAr : r.primaryServiceEn}</p>
                        <p className="font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          FDI: {r.toothNumbersSummary || '—'} · {r.totalUnits}u · {r.primaryShade}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                          {r.tryInStatus === 3 ? <CheckCircle size={12} /> : r.tryInStatus === 1 ? <Truck size={12} /> : <Clock size={12} />}
                          {pickLang(lang, st.ar, st.en, st.fr)}
                        </span>
                        {r.tryInNotes && (
                          <p className="mt-1 max-w-[200px] truncate text-[10px]" style={{ color: 'var(--ink-muted)' }} title={r.tryInNotes}>
                            {r.tryInNotes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-num font-semibold">
                        {r.tryInSentAtUtc ? fmtDate(r.tryInSentAtUtc) : '—'}
                      </td>
                      <td className="px-4 py-3 font-num font-semibold">
                        {r.tryInReturnedAtUtc ? (
                          <span style={{ color: 'var(--brand-teal-ink)' }}>{fmtDate(r.tryInReturnedAtUtc)}</span>
                        ) : (
                          <span style={{ color: 'var(--accent-coral-ink)' }}>{pickLang(lang, 'لم ترجع بعد', 'Pending', 'En attente')}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {r.tryInStatus === 1 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setReturnTarget(r)
                                setReturnDate(fmtDate(new Date().toISOString()))
                                setReturnApproved(true)
                                setReturnFeedback('')
                                setReturnNotes('')
                              }}
                              className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                            >
                              <ArrowCounterClockwise size={13} />
                              {pickLang(lang, 'رجعت للمعمل', 'Returned', 'Retour')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCaseId(r.caseId)
                                setSendDate(fmtDate(new Date().toISOString()))
                                setSendNotes('')
                                setSendOpen(true)
                              }}
                              className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                            >
                              <Truck size={13} />
                              {pickLang(lang, 'خروج بروفة', 'Send Out', 'Envoyer')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void openCaseReceipt(r.caseId, lang)}
                            title={pickLang(lang, 'طباعة الإيصال (ببيانات البروفة)', 'Print Delivery Receipt', 'Imprimer le reçu')}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                            style={{ color: 'var(--brand-teal-ink)' }}
                          >
                            <Printer size={13} />
                            {pickLang(lang, 'الإيصال', 'Receipt', 'Reçu')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <PaginationBar
        lang={lang}
        page={page}
        pageSize={PAGE_SIZE}
        totalCount={dash?.items.totalCount ?? rows.length}
        onPageChange={setPage}
        isFetching={tryInsQuery.isFetching}
      />

      {/* Send Case for Try-In Modal */}
      <Modal
        open={sendOpen}
        onClose={() => setSendOpen(false)}
        dismissible={!sendMutation.isPending}
        size="md"
        title={pickLang(lang, 'إرسال حالة للبروفة (Try-In)', 'Send Case for Try-In', 'Envoyer un cas en Try-In')}
        footer={
          <>
            <Button onClick={() => setSendOpen(false)}>{pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}</Button>
            <Button variant="primary" loading={sendMutation.isPending} disabled={!selectedCaseId} onClick={() => sendMutation.mutate()}>
              {pickLang(lang, 'تأكيد خروج البروفة', 'Confirm Try-In Sent', 'Confirmer')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={pickLang(lang, 'ابحث عن الحالة (برقم الحالة أو كود الدكتور أو المريض)', 'Find Case', 'Rechercher un cas')}>
            <input
              value={casePickerSearch}
              onChange={(e) => setCasePickerSearch(e.target.value)}
              placeholder={pickLang(lang, 'مثال: CASE- أو DR-0001 أو اسم المريض...', 'CASE- / DR-0001 / Patient...')}
              className="ui-control w-full"
            />
          </Field>
          <Field label={pickLang(lang, 'اختر الحالة', 'Select Case', 'Sélectionner le cas')} required>
            <select value={selectedCaseId} onChange={(e) => setSelectedCaseId(e.target.value)} className="ui-control w-full">
              <option value="">{pickLang(lang, '— اختر الحالة —', '— Select case —', '— Choisir —')}</option>
              {(activeCasesQuery.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.caseNumber} · {c.patientName} ({c.doctorCode ? `${c.doctorCode} · ` : ''}{c.doctorNameAr}) — {c.primaryServiceAr}
                </option>
              ))}
            </select>
          </Field>
          <Field label={pickLang(lang, 'تاريخ خروج البروفة للعيادة', 'Try-In Send Date', 'Date de sortie')} required>
            <input type="date" dir="ltr" value={sendDate} onChange={(e) => setSendDate(e.target.value)} className="ui-control font-num w-full" />
          </Field>
          <Field label={pickLang(lang, 'ملاحظات البروفة (اختياري)', 'Try-In Notes', 'Notes')}>
            <textarea rows={2} value={sendNotes} onChange={(e) => setSendNotes(e.target.value)} placeholder={pickLang(lang, 'مثال: بروفة كوبينج / بروفة بسكويت لفحص الإطباق...', 'e.g. Biscuit try-in for occlusion check...')} className="ui-control w-full resize-none" />
          </Field>
        </div>
      </Modal>

      {/* Return Case from Try-In Modal */}
      <Modal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        dismissible={!returnMutation.isPending}
        size="md"
        title={pickLang(lang, `تسجيل رجوع البروفة للمعمل — ${returnTarget?.caseNumber ?? ''}`, `Record Try-In Return — ${returnTarget?.caseNumber ?? ''}`)}
        footer={
          <>
            <Button onClick={() => setReturnTarget(null)}>{pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}</Button>
            <Button variant="primary" loading={returnMutation.isPending} onClick={() => returnMutation.mutate()}>
              {pickLang(lang, 'حفظ تاريخ الرجوع', 'Save Return Date', 'Enregistrer le retour')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={pickLang(lang, 'تاريخ رجوع الحالة للمعمل', 'Date Returned to Lab', 'Date de retour au labo')} required>
            <input type="date" dir="ltr" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className="ui-control font-num w-full" />
          </Field>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-xs font-bold" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
            <input type="checkbox" checked={returnApproved} onChange={(e) => setReturnApproved(e.target.checked)} />
            <span>{pickLang(lang, 'تمت موافقة الدكتور على البروفة (جاهزة للتقفيل والجليز النهائي)', 'Approved by doctor (ready for final glaze & finish)', 'Approuvé par le praticien')}</span>
          </label>
          <Field label={pickLang(lang, 'ملاحظات / تعديلات الدكتور بعد البروفة', 'Doctor Feedback', 'Retours du praticien')}>
            <textarea rows={2} value={returnFeedback} onChange={(e) => setReturnFeedback(e.target.value)} placeholder={pickLang(lang, 'مثال: تعديل الإطباق على سن 16 / الموافقة على اللون والشكل...', 'e.g. Adjust occlusion on 16 / shade approved...')} className="ui-control w-full resize-none" />
          </Field>
          <Field label={pickLang(lang, 'ملاحظات داخلية للمعمل (اختياري)', 'Lab Notes', 'Remarques labo')}>
            <input value={returnNotes} onChange={(e) => setReturnNotes(e.target.value)} className="ui-control w-full" />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
