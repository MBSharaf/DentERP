import { ArrowCounterClockwise, ChartBar, GearSix, Plus, Trash } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedJson, authedPagedList } from '../api/client'
import { CASE_STATUS_META, fmtDate, fmtMoney, pickLang, REMAKE_FAULT_LABELS } from '../api/enums'
import { PaginationBar } from '../components/PaginationBar'
import { ListRowsSkeleton } from '../components/Skeleton'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

interface RemakeItem {
  id: string
  caseNumber: string
  parentCaseNumber?: string | null
  doctorNameAr: string
  doctorNameEn: string
  patientName: string
  scope: number // 0 Full, 1 Partial
  teethSummary: string
  totalUnits: number
  reason: string
  faultParty: number
  paymentType: number // 0 Free, 1 Paid, 2 PartiallyPaid
  remakeCost: number
  chargeToDoctor?: number | null
  departmentName?: string | null
  responsibleTechnicianName?: string | null
  assignedTechnicianName?: string | null
  supplierName?: string | null
  status: number
  createdAtUtc: string
  dueDateUtc: string
  completedAtUtc?: string | null
}

interface BreakdownRow {
  key: string
  label: string
  count: number
  units: number
  totalCost: number
  totalCharged: number
}

interface RemakeReport {
  totalCasesInPeriod: number
  totalRemakes: number
  fullCaseRemakes: number
  partialItemRemakes: number
  remakePercentage: number
  averageTurnaroundHours: number
  freeCount: number
  paidCount: number
  partiallyPaidCount: number
  totalRemakeCost: number
  totalChargedToDoctors: number
  byTechnician: BreakdownRow[]
  byDepartment: BreakdownRow[]
  byDoctor: BreakdownRow[]
  bySupplier: BreakdownRow[]
  byReason: BreakdownRow[]
  byFaultParty: BreakdownRow[]
}

interface ReasonOption {
  id: string
  code: string
  nameAr: string
  nameEn: string
  nameFr: string
  isDefault: boolean
  isActive: boolean
}

const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }

export function RemakesView({
  lang,
  canManageSettings,
  onOpenCase,
}: {
  lang: Lang
  canManageSettings: boolean
  onOpenCase?: (caseId: string) => void
}) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'list' | 'reports' | 'reasons'>('list')
  const [faultFilter, setFaultFilter] = useState('')
  const [payFilter, setPayFilter] = useState('')
  const [page, setPage] = useState(1)
  const REMAKES_PAGE_SIZE = 25
  const [newNameAr, setNewNameAr] = useState('')
  const [newNameEn, setNewNameEn] = useState('')
  const [newNameFr, setNewNameFr] = useState('')

  useEffect(() => {
    setPage(1)
  }, [faultFilter, payFilter])

  const listQuery = useQuery({
    queryKey: ['remakes-list', page, faultFilter, payFilter],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), pageSize: String(REMAKES_PAGE_SIZE) })
      if (faultFilter) qs.set('faultParty', faultFilter)
      if (payFilter) qs.set('paymentType', payFilter)
      return authedPagedList<RemakeItem[]>(`/api/v1/remakes?${qs.toString()}`)
    },
    placeholderData: (prev) => prev,
  })

  const reportQuery = useQuery({
    queryKey: ['remakes-report'],
    queryFn: () => authedJson<RemakeReport>('/api/v1/remakes/reports'),
    enabled: canManageSettings && tab === 'reports',
  })

  const reasonsQuery = useQuery({
    queryKey: ['remake-reasons-all'],
    queryFn: () => authedJson<ReasonOption[]>('/api/v1/remakes/reasons?includeInactive=true'),
    enabled: tab === 'reasons',
  })

  const addReasonMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/remakes/reasons', {
        method: 'POST',
        body: JSON.stringify({ code: null, nameAr: newNameAr.trim(), nameEn: newNameEn.trim() || newNameAr.trim(), nameFr: newNameFr.trim() || newNameEn.trim() || newNameAr.trim(), isActive: true }),
      }),
    onSuccess: () => {
      setNewNameAr('')
      setNewNameEn('')
      setNewNameFr('')
      void queryClient.invalidateQueries({ queryKey: ['remake-reasons-all'] })
      void queryClient.invalidateQueries({ queryKey: ['remake-reasons'] })
    },
  })

  const deleteReasonMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/remakes/reasons/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['remake-reasons-all'] }),
  })

  const remakes = listQuery.data?.items ?? []
  const totalRemakes = listQuery.data?.totalCount ?? remakes.length
  const report = reportQuery.data

  const payLabel = (pt: number) =>
    pt === 0
      ? pickLang(lang, 'مجاني', 'Free', 'Gratuit')
      : pt === 1
        ? pickLang(lang, 'مدفوع', 'Paid', 'Payant')
        : pickLang(lang, 'مدفوع جزئياً', 'Partially Paid', 'Partiellement payant')

  const BreakdownCard = ({ title, rows }: { title: string; rows: BreakdownRow[] }) => (
    <SpotlightCard interactive={false} className="space-y-2 p-4">
      <h4 className="text-xs font-black">{title}</h4>
      {rows.length === 0 ? (
        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>—</p>
      ) : (
        <div className="space-y-1.5">
          {rows.map((r) => (
            <div key={r.key} className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
              <span className="truncate font-bold">{r.label}</span>
              <span className="font-num shrink-0 text-[11px]">
                <b>{r.count}</b> ({r.units}u) · {fmtMoney(r.totalCost, lang)}
              </span>
            </div>
          ))}
        </div>
      )}
    </SpotlightCard>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('list')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${tab === 'list' ? 'btn-coral' : 'btn-surface'}`}>
          <ArrowCounterClockwise size={15} /> {pickLang(lang, 'سجل إعادة التصنيع', 'Remake Tracker', 'Suivi des reprises')} ({remakes.length})
        </button>
        {canManageSettings && (
          <>
            <button type="button" onClick={() => setTab('reports')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${tab === 'reports' ? 'btn-coral' : 'btn-surface'}`}>
              <ChartBar size={15} /> {pickLang(lang, 'تقارير وتحليلات Remake', 'Remake Reports', 'Rapports Reprises')}
            </button>
            <button type="button" onClick={() => setTab('reasons')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${tab === 'reasons' ? 'btn-coral' : 'btn-surface'}`}>
              <GearSix size={15} /> {pickLang(lang, 'إعدادات أسباب الإعادة', 'Remake Reasons Settings', 'Motifs de reprise')}
            </button>
          </>
        )}
      </div>

      {tab === 'list' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <select value={faultFilter} onChange={(e) => setFaultFilter(e.target.value)} className="w-48 rounded-xl border px-3 py-2 text-xs" style={inputStyle}>
              <option value="">{pickLang(lang, 'كل المسؤوليات', 'All Responsible Parties', 'Toutes responsabilités')}</option>
              {Object.entries(REMAKE_FAULT_LABELS).filter(([k]) => k !== '0').map(([k, v]) => (
                <option key={k} value={k}>{pickLang(lang, v.ar, v.en, v.fr)}</option>
              ))}
            </select>
            <select value={payFilter} onChange={(e) => setPayFilter(e.target.value)} className="w-44 rounded-xl border px-3 py-2 text-xs" style={inputStyle}>
              <option value="">{pickLang(lang, 'كل أنواع التكلفة', 'All Payment Types', 'Tous types')}</option>
              <option value="0">{pickLang(lang, 'مجاني', 'Free', 'Gratuit')}</option>
              <option value="1">{pickLang(lang, 'مدفوع', 'Paid', 'Payant')}</option>
              <option value="2">{pickLang(lang, 'مدفوع جزئياً', 'Partially Paid', 'Partiel')}</option>
            </select>
          </div>

          {/* Mobile Native Remake Cards (<md) — zero horizontal overflow on 390px screens */}
          <div className="space-y-2.5 md:hidden">
            {listQuery.isLoading ? (
              <ListRowsSkeleton rows={4} />
            ) : remakes.length === 0 ? (
              <SpotlightCard interactive={false} className="p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                {pickLang(lang, 'لا توجد حالات إعادة تصنيع.', 'No remakes recorded.', 'Aucune reprise.')}
              </SpotlightCard>
            ) : (
              remakes.map((r) => {
                const fault = REMAKE_FAULT_LABELS[r.faultParty] ?? REMAKE_FAULT_LABELS[0]
                const st = CASE_STATUS_META[r.status] ?? CASE_STATUS_META[0]
                return (
                  <SpotlightCard
                    key={r.id}
                    interactive={false}
                    className="cursor-pointer space-y-2 p-3.5"
                    onClick={() => onOpenCase?.(r.id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-num text-xs font-black" dir="ltr">{r.caseNumber}</span>
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: r.scope === 1 ? 'var(--bg-teal-tint)' : 'var(--bg-coral-tint)' }}>
                            {r.scope === 1 ? pickLang(lang, 'جزئي', 'Partial', 'Partiel') : pickLang(lang, 'كلي', 'Full', 'Complet')}
                          </span>
                        </div>
                        {r.parentCaseNumber && (
                          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }} dir="ltr">← {r.parentCaseNumber}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                        {pickLang(lang, st.ar, st.en, st.fr)}
                      </span>
                    </div>
                    <div className="text-xs font-bold">
                      {pickLang(lang, r.doctorNameAr, r.doctorNameEn)} · <span style={{ color: 'var(--ink-muted)' }}>{r.patientName}</span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                      {r.reason} · {pickLang(lang, fault.ar, fault.en, fault.fr)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}>
                      <span dir="ltr">{r.teethSummary} ({r.totalUnits})</span>
                      <span className="font-num font-bold" style={{ color: 'var(--ink-primary)' }}>
                        {payLabel(r.paymentType)} · {fmtMoney(r.remakeCost, lang)}
                      </span>
                      <span>{fmtDate(r.dueDateUtc, lang)}</span>
                    </div>
                  </SpotlightCard>
                )
              })
            )}
          </div>

          {/* Desktop Remakes Table (md+) */}
          <SpotlightCard interactive={false} className="hidden overflow-x-auto p-0 md:block">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}>
                  <th className="p-3 text-start">{pickLang(lang, 'رقم Remake', 'Remake #', 'N° Reprise')}</th>
                  <th className="p-3 text-start">{pickLang(lang, 'النوع / الأسنان', 'Scope / Teeth', 'Portée / Dents')}</th>
                  <th className="p-3 text-start">{pickLang(lang, 'الطبيب', 'Doctor', 'Dentiste')}</th>
                  <th className="p-3 text-start">{pickLang(lang, 'السبب والمسؤولية', 'Reason & Fault', 'Motif & Resp.')}</th>
                  <th className="p-3 text-start">{pickLang(lang, 'التكلفة', 'Billing', 'Coût')}</th>
                  <th className="p-3 text-start">{pickLang(lang, 'الحالة', 'Status', 'Statut')}</th>
                  <th className="p-3 text-start">{pickLang(lang, 'التسليم', 'Due', 'Échéance')}</th>
                </tr>
              </thead>
              <tbody>
                {listQuery.isLoading ? (
                  <tr><td colSpan={7} className="p-4"><ListRowsSkeleton rows={5} /></td></tr>
                ) : remakes.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'لا توجد حالات إعادة تصنيع.', 'No remakes recorded.', 'Aucune reprise.')}</td></tr>
                ) : (
                  remakes.map((r) => {
                    const fault = REMAKE_FAULT_LABELS[r.faultParty] ?? REMAKE_FAULT_LABELS[0]
                    const st = CASE_STATUS_META[r.status] ?? CASE_STATUS_META[0]
                    return (
                      <tr
                        key={r.id}
                        onClick={() => onOpenCase?.(r.id)}
                        className="cursor-pointer border-b hover:bg-[var(--bg-surface-2)]"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <td className="p-3">
                          <div className="font-num font-black" dir="ltr">{r.caseNumber}</div>
                          {r.parentCaseNumber && <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }} dir="ltr">← {r.parentCaseNumber}</div>}
                        </td>
                        <td className="p-3">
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: r.scope === 1 ? 'var(--bg-teal-tint)' : 'var(--bg-coral-tint)' }}>
                            {r.scope === 1 ? pickLang(lang, 'جزئي', 'Partial', 'Partiel') : pickLang(lang, 'كلي', 'Full', 'Complet')}
                          </span>
                          <div className="mt-0.5 text-[11px]" dir="ltr">{r.teethSummary} ({r.totalUnits})</div>
                        </td>
                        <td className="p-3">
                          <div className="font-bold">{pickLang(lang, r.doctorNameAr, r.doctorNameEn)}</div>
                          <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{r.patientName}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold">{r.reason}</div>
                          <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, fault.ar, fault.en, fault.fr)} {r.responsibleTechnicianName ? `· ${r.responsibleTechnicianName}` : ''}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-bold">{payLabel(r.paymentType)}</div>
                          <div className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtMoney(r.remakeCost, lang)}</div>
                        </td>
                        <td className="p-3"><span className="rounded-lg px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>{pickLang(lang, st.ar, st.en, st.fr)}</span></td>
                        <td className="p-3">{fmtDate(r.dueDateUtc, lang)}</td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </SpotlightCard>
          <PaginationBar
            lang={lang}
            page={page}
            pageSize={REMAKES_PAGE_SIZE}
            totalCount={totalRemakes}
            onPageChange={setPage}
            isFetching={listQuery.isFetching}
          />
        </div>
      )}

      {tab === 'reports' && report && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <SpotlightCard interactive={false} className="p-4">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'إجمالي Remakes', 'Total Remakes', 'Total reprises')}</div>
              <div className="font-num mt-1 text-2xl font-black">{report.totalRemakes}</div>
              <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, `جزئي ${report.partialItemRemakes} · كلي ${report.fullCaseRemakes}`, `${report.partialItemRemakes} partial · ${report.fullCaseRemakes} full`)}</div>
            </SpotlightCard>
            <SpotlightCard interactive={false} className="p-4">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'نسبة الإعادة', 'Remake %', 'Taux de reprise')}</div>
              <div className="font-num mt-1 text-2xl font-black" style={{ color: 'var(--accent-coral)' }}>{report.remakePercentage}%</div>
            </SpotlightCard>
            <SpotlightCard interactive={false} className="p-4">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'متوسط مدة التنفيذ', 'Avg Turnaround', 'Délai moyen')}</div>
              <div className="font-num mt-1 text-2xl font-black">{report.averageTurnaroundHours}h</div>
            </SpotlightCard>
            <SpotlightCard interactive={false} className="p-4">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'مجاني vs مدفوع', 'Free vs Paid', 'Gratuit / Payant')}</div>
              <div className="font-num mt-1 text-lg font-black">{report.freeCount} / {report.paidCount + report.partiallyPaidCount}</div>
            </SpotlightCard>
            <SpotlightCard interactive={false} className="p-4">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'التكلفة / المحصّل', 'Cost / Charged', 'Coût / Facturé')}</div>
              <div className="font-num mt-1 text-sm font-black">{fmtMoney(report.totalRemakeCost, lang)}</div>
              <div className="font-num text-[10px] text-emerald-600">{fmtMoney(report.totalChargedToDoctors, lang)}</div>
            </SpotlightCard>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <BreakdownCard title={pickLang(lang, 'حسب الفني', 'By Technician', 'Par technicien')} rows={report.byTechnician} />
            <BreakdownCard title={pickLang(lang, 'حسب القسم', 'By Department', 'Par département')} rows={report.byDepartment} />
            <BreakdownCard title={pickLang(lang, 'حسب الطبيب', 'By Doctor', 'Par dentiste')} rows={report.byDoctor} />
            <BreakdownCard title={pickLang(lang, 'حسب المورد', 'By Supplier', 'Par fournisseur')} rows={report.bySupplier} />
            <BreakdownCard title={pickLang(lang, 'حسب السبب', 'By Reason', 'Par motif')} rows={report.byReason} />
            <BreakdownCard title={pickLang(lang, 'حسب المسؤولية', 'By Responsible Party', 'Par responsabilité')} rows={report.byFaultParty} />
          </div>
        </div>
      )}

      {tab === 'reasons' && canManageSettings && (
        <SpotlightCard interactive={false} className="space-y-4 p-5">
          <h3 className="text-sm font-black">{pickLang(lang, 'إضافة سبب إعادة تصنيع مخصص', 'Add Custom Remake Reason', 'Ajouter un motif personnalisé')}</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input value={newNameAr} onChange={(e) => setNewNameAr(e.target.value)} placeholder={pickLang(lang, 'الاسم بالعربية *', 'Arabic Name *', 'Nom AR *')} className={inputCls} style={inputStyle} />
            <input value={newNameEn} onChange={(e) => setNewNameEn(e.target.value)} placeholder={pickLang(lang, 'الاسم بالإنجليزية', 'English Name', 'Nom EN')} className={inputCls} style={inputStyle} />
            <input value={newNameFr} onChange={(e) => setNewNameFr(e.target.value)} placeholder={pickLang(lang, 'الاسم بالفرنسية', 'French Name', 'Nom FR')} className={inputCls} style={inputStyle} />
            <button type="button" disabled={!newNameAr.trim() || addReasonMutation.isPending} onClick={() => addReasonMutation.mutate()} className="btn-coral inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50">
              <Plus weight="bold" size={14} /> {pickLang(lang, 'إضافة سبب', 'Add Reason', 'Ajouter')}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(reasonsQuery.data ?? []).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <div>
                  <div className="font-bold">{pickLang(lang, r.nameAr, r.nameEn, r.nameFr)}</div>
                  <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{r.nameEn} · {r.nameFr}</div>
                </div>
                {!r.isDefault && (
                  <button type="button" onClick={() => deleteReasonMutation.mutate(r.id)} className="cursor-pointer rounded-lg p-1 text-red-600"><Trash size={14} /></button>
                )}
              </div>
            ))}
          </div>
        </SpotlightCard>
      )}
    </div>
  )
}
