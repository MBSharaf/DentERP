import {
  ArrowBendUpLeft,
  ArrowRight,
  CheckCircle,
  Clock,
  Eye,
  Funnel,
  Lightning,
  NotePencil,
  Pause,
  Play,
  ShieldCheck,
  Warning,
  WarningOctagon,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedJson } from '../api/client'
import { fmtDate, pickLang } from '../api/enums'
import { CardGridSkeleton } from '../components/Skeleton'
import { SpotlightCard } from '../components/SpotlightCard'
import { useDebounce } from '../hooks/useDebounce'
import { renderDeptIcon, type DepartmentDto } from './DepartmentsAndWorkflowsView'
import type { Lang } from '../i18n/translations'

interface DepartmentCaseCard {
  caseId: string
  caseNumber: string
  doctorId: string
  doctorNameAr: string
  doctorNameEn: string
  patientName: string
  serviceNameAr: string
  serviceNameEn: string
  toothNumbersCsv: string
  totalUnits: number
  shade: string
  currentStageId: string
  currentStageCode: string
  currentStageNameAr: string
  currentStageNameEn: string
  stageStatus: number
  caseStatus: number
  assignedTechnicianId?: string | null
  assignedTechnicianName?: string | null
  dueDateUtc: string
  isUrgent: boolean
  isOverdue: boolean
  isOnHold: boolean
  isPaused: boolean
  requiresManagerApproval: boolean
  managerApproved: boolean
  requiresDoctorApproval: boolean
  problemReported: boolean
  problemDescription?: string | null
  progressPercent: number
}

interface DepartmentDashboardData {
  department: DepartmentDto
  pendingCount: number
  inProgressCount: number
  overdueCount: number
  urgentCount: number
  waitingApprovalCount: number
  completedCount: number
  cases: DepartmentCaseCard[]
}

// Matches Denttag.Domain.Entities.StageActionType
const StageAction = {
  StartWork: 0,
  PauseWork: 1,
  ResumeWork: 2,
  CompleteStage: 3,
  TransferToNextStage: 4,
  ReturnToPreviousStage: 5,
  PutOnHold: 6,
  ReleaseHold: 7,
  AddNote: 8,
  UploadFiles: 9,
  ReportProblem: 10,
  ManagerApprove: 11,
} as const

const inputCls = 'rounded-xl border px-3 py-2 text-xs outline-none'
const inputStyle = {
  backgroundColor: 'var(--bg-surface-2)',
  borderColor: 'var(--border-hairline)',
  color: 'var(--ink-primary)',
}

export function DepartmentDashboardView({
  lang,
  onOpenCase,
}: {
  lang: Lang
  onOpenCase: (caseId: string) => void
}) {
  const queryClient = useQueryClient()
  const [selectedDeptId, setSelectedDeptId] = useState<string>('')
  const [bucket, setBucket] = useState<string>('all')
  const [priority, setPriority] = useState<string>('all')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 280)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  // Modal for actions requiring reason/note (Return, Hold, Problem, Note)
  const [actionModal, setActionModal] = useState<{
    card: DepartmentCaseCard
    actionType: number
    title: string
    needsReason: boolean
  } | null>(null)
  const [actionReason, setActionReason] = useState('')
  const [actionNotes, setActionNotes] = useState('')

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  const deptsQuery = useQuery({
    queryKey: ['departments-active'],
    queryFn: () => authedJson<DepartmentDto[]>('/api/v1/departments?includeInactive=false'),
  })

  const depts = deptsQuery.data ?? []

  useEffect(() => {
    if (!selectedDeptId && depts.length > 0) {
      setSelectedDeptId(depts[0].id)
    }
  }, [depts, selectedDeptId])

  const qs = new URLSearchParams()
  if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim())
  if (bucket !== 'all') qs.set('bucket', bucket)
  if (priority !== 'all') qs.set('priority', priority)
  if (fromDate) qs.set('fromDate', new Date(fromDate).toISOString())
  if (toDate) qs.set('toDate', new Date(toDate).toISOString())

  const dashQuery = useQuery({
    queryKey: ['dept-dashboard', selectedDeptId, qs.toString()],
    queryFn: () => authedJson<DepartmentDashboardData>(`/api/v1/departments/${selectedDeptId}/dashboard?${qs.toString()}`),
    enabled: Boolean(selectedDeptId),
  })

  const stageActionMutation = useMutation({
    mutationFn: ({ caseId, stageId, payload }: { caseId: string; stageId: string; payload: Record<string, unknown> }) =>
      authedJson(`/api/v1/cases/${caseId}/stages/${stageId}/action`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dept-dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['departments-active'] })
      void queryClient.invalidateQueries({ queryKey: ['cases'] })
      setActionModal(null)
      setActionReason('')
      setActionNotes('')
      showToast(pickLang(lang, 'تم تنفيذ الإجراء وتحديث المسار ✓', 'Stage action recorded ✓', 'Action enregistrée ✓'))
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Action failed'),
  })

  const dash = dashQuery.data

  const kpis = [
    { key: 'pending', label: pickLang(lang, 'قيد الانتظار', 'Pending', 'En attente'), val: dash?.pendingCount ?? 0, color: '#6B7785' },
    { key: 'in_progress', label: pickLang(lang, 'جاري العمل', 'In Progress', 'En cours'), val: dash?.inProgressCount ?? 0, color: '#76ABAE' },
    { key: 'overdue', label: pickLang(lang, 'متأخرة', 'Overdue', 'En retard'), val: dash?.overdueCount ?? 0, color: '#DC2626' },
    { key: 'urgent', label: pickLang(lang, 'مستعجلة', 'Urgent', 'Urgent'), val: dash?.urgentCount ?? 0, color: '#FF5722' },
    { key: 'waiting_approval', label: pickLang(lang, 'بانتظار الموافقة', 'Waiting Approval', 'En attente validation'), val: dash?.waitingApprovalCount ?? 0, color: '#D97706' },
    { key: 'completed', label: pickLang(lang, 'مكتملة بالقسم', 'Completed', 'Terminé'), val: dash?.completedCount ?? 0, color: '#16A34A' },
  ]

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 end-5 z-50 rounded-2xl px-4 py-3 text-xs font-bold text-white shadow-xl" style={{ backgroundColor: 'var(--brand-teal-solid)' }}>
          {toast}
        </div>
      )}

      {/* Department Selector */}
      <SpotlightCard className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-black">
            {pickLang(lang, 'لوحة تشغيل الأقسام', 'Department Operations Dashboard', 'Tableau de Bord par Département')}
          </h2>
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'يعرض كل قسم حالاته فقط مع إجراءات المرحلة الكاملة', 'Each department sees only its routed cases with live stage actions', 'Chaque département affiche uniquement ses dossiers assignés')}
          </span>
        </div>

        {depts.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'لم يتم إنشاء أقسام بعد. افتح «الأقسام والمسارات» لإضافة أقسامك.', 'No departments yet. Open Departments & Workflows to create them.', 'Aucun département configuré.')}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {depts.map((d) => {
              const active = d.id === selectedDeptId
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setSelectedDeptId(d.id)
                    setBucket('all')
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition"
                  style={{
                    backgroundColor: active ? d.colorHex : 'var(--bg-surface-2)',
                    color: active ? '#FFFFFF' : 'var(--ink-primary)',
                    borderColor: active ? d.colorHex : 'var(--border-hairline)',
                  }}
                >
                  {renderDeptIcon(d.iconName, 16)}
                  <span>{pickLang(lang, d.nameAr, d.nameEn, d.nameFr ?? d.nameEn)}</span>
                  <span className="rounded-full bg-black/15 px-2 py-0.5 text-[10px]">{d.activeCasesCount}</span>
                </button>
              )
            })}
          </div>
        )}
      </SpotlightCard>

      {/* 6 KPI Bucket Cards */}
      {selectedDeptId && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {kpis.map((k) => {
              const isSelected = bucket === k.key
              return (
                <button
                  key={k.key}
                  type="button"
                  onClick={() => setBucket(isSelected ? 'all' : k.key)}
                  className="card-surface cursor-pointer rounded-2xl border p-3.5 text-start transition hover:scale-[1.01]"
                  style={{ borderColor: isSelected ? k.color : 'var(--border-hairline)' }}
                >
                  <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{k.label}</div>
                  <div className="font-num mt-1 text-2xl font-black" style={{ color: k.color }}>{k.val}</div>
                </button>
              )
            })}
          </div>

          {/* Filter Bar */}
          <SpotlightCard className="p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <Funnel size={16} style={{ color: 'var(--brand-teal-ink)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={pickLang(lang, 'بحث برقم الحالة، الدكتور، أو المريض...', 'Search case #, doctor, or patient...', 'Rechercher dossier, praticien, patient...')}
                className={`${inputCls} min-w-[200px] flex-1`}
                style={inputStyle}
              />
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className={inputCls} style={inputStyle}>
                <option value="all">{pickLang(lang, 'كل الأولويات', 'All Priorities', 'Toutes priorités')}</option>
                <option value="urgent">{pickLang(lang, 'مستعجلة فقط', 'Urgent Only', 'Urgents')}</option>
                <option value="overdue">{pickLang(lang, 'متأخرة فقط', 'Overdue Only', 'En retard')}</option>
                <option value="normal">{pickLang(lang, 'عادية', 'Normal', 'Normale')}</option>
              </select>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} style={inputStyle} />
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} style={inputStyle} />
              {(bucket !== 'all' || priority !== 'all' || search || fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setBucket('all')
                    setPriority('all')
                    setSearch('')
                    setFromDate('')
                    setToDate('')
                  }}
                  className="btn-surface cursor-pointer rounded-xl px-3 py-2 text-xs font-bold"
                >
                  {pickLang(lang, 'مسح الفلاتر', 'Clear', 'Réinitialiser')}
                </button>
              )}
            </div>
          </SpotlightCard>

          {/* Cases Grid */}
          {dashQuery.isLoading ? (
            <CardGridSkeleton count={4} colsClass="grid-cols-1 lg:grid-cols-2" />
          ) : (dash?.cases.length ?? 0) === 0 ? (
            <SpotlightCard className="p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'لا توجد حالات مطابقة في هذا القسم حالياً.', 'No matching cases in this department.', 'Aucun dossier correspondant dans ce département.')}
            </SpotlightCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {dash!.cases.map((c) => (
                <SpotlightCard key={`${c.caseId}-${c.currentStageId}`} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-sm font-black" dir="ltr">{c.caseNumber}</span>
                        {c.isUrgent && (
                          <span className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ backgroundColor: 'var(--accent-coral)' }}>
                            <Lightning weight="fill" size={11} /> {pickLang(lang, 'مستعجل', 'Urgent', 'Urgent')}
                          </span>
                        )}
                        {c.isOverdue && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            <Warning weight="fill" size={11} /> {pickLang(lang, 'متأخر', 'Overdue', 'Retard')}
                          </span>
                        )}
                        {c.isOnHold && (
                          <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
                            On Hold
                          </span>
                        )}
                        {c.problemReported && (
                          <span className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                            <WarningOctagon size={11} /> {pickLang(lang, 'مشكلة مبلّغة', 'Issue', 'Problème')}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs font-semibold">
                        {pickLang(lang, c.doctorNameAr, c.doctorNameEn, c.doctorNameEn)} · {c.patientName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenCase(c.caseId)}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                    >
                      <Eye size={13} /> {pickLang(lang, 'التفاصيل', 'Open', 'Ouvrir')}
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl p-2.5 text-[11px] sm:grid-cols-4" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                    <div>
                      <span className="block text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'الخدمة', 'Service', 'Service')}</span>
                      <span className="font-bold">{pickLang(lang, c.serviceNameAr, c.serviceNameEn, c.serviceNameEn)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'الأسنان / اللون', 'Teeth / Shade', 'Dents / Teinte')}</span>
                      <span className="font-mono font-bold" dir="ltr">{c.toothNumbersCsv || '—'} · {c.shade}</span>
                    </div>
                    <div>
                      <span className="block text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'المرحلة الحالية', 'Current Stage', 'Étape')}</span>
                      <span className="font-bold" style={{ color: 'var(--brand-teal-ink)' }}>{pickLang(lang, c.currentStageNameAr, c.currentStageNameEn, c.currentStageNameEn)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'التسليم / الفني', 'Due / Tech', 'Échéance / Tech')}</span>
                      <span className="font-num font-bold">{fmtDate(c.dueDateUtc)} · {c.assignedTechnicianName || '—'}</span>
                    </div>
                  </div>

                  {c.problemReported && c.problemDescription && (
                    <div className="mt-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                      {pickLang(lang, 'مشكلة:', 'Problem:', 'Problème :')} {c.problemDescription}
                    </div>
                  )}

                  {/* Stage Actions Bar */}
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
                    {(c.stageStatus === 0 || c.isPaused) && !c.isOnHold && (
                      <button
                        type="button"
                        disabled={stageActionMutation.isPending}
                        onClick={() =>
                          stageActionMutation.mutate({
                            caseId: c.caseId,
                            stageId: c.currentStageId,
                            payload: { actionType: c.isPaused ? StageAction.ResumeWork : StageAction.StartWork },
                          })
                        }
                        className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      >
                        <Play weight="fill" size={12} /> {c.isPaused ? pickLang(lang, 'استئناف', 'Resume', 'Reprendre') : pickLang(lang, 'بدء العمل', 'Start Work', 'Démarrer')}
                      </button>
                    )}

                    {c.stageStatus === 1 && !c.isPaused && (
                      <button
                        type="button"
                        disabled={stageActionMutation.isPending}
                        onClick={() =>
                          stageActionMutation.mutate({
                            caseId: c.caseId,
                            stageId: c.currentStageId,
                            payload: { actionType: StageAction.PauseWork },
                          })
                        }
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      >
                        <Pause size={12} /> {pickLang(lang, 'إيقاف مؤقت', 'Pause', 'Pause')}
                      </button>
                    )}

                    {c.requiresManagerApproval && !c.managerApproved && (
                      <button
                        type="button"
                        disabled={stageActionMutation.isPending}
                        onClick={() =>
                          stageActionMutation.mutate({
                            caseId: c.caseId,
                            stageId: c.currentStageId,
                            payload: { actionType: StageAction.ManagerApprove },
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                        style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}
                      >
                        <ShieldCheck weight="fill" size={12} /> {pickLang(lang, 'موافقة المدير', 'Manager Approve', 'Valider (Resp.)')}
                      </button>
                    )}

                    {c.stageStatus !== 2 && !c.isOnHold && (
                      <>
                        <button
                          type="button"
                          disabled={stageActionMutation.isPending}
                          onClick={() =>
                            stageActionMutation.mutate({
                              caseId: c.caseId,
                              stageId: c.currentStageId,
                              payload: { actionType: StageAction.CompleteStage },
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                          style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
                        >
                          <CheckCircle weight="fill" size={12} /> {pickLang(lang, 'إكمال', 'Complete', 'Terminer')}
                        </button>
                        <button
                          type="button"
                          disabled={stageActionMutation.isPending}
                          onClick={() =>
                            stageActionMutation.mutate({
                              caseId: c.caseId,
                              stageId: c.currentStageId,
                              payload: { actionType: StageAction.TransferToNextStage },
                            })
                          }
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                        >
                          <ArrowRight size={12} /> {pickLang(lang, 'نقل للتالي', 'Transfer Next', 'Étape suiv.')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActionModal({
                              card: c,
                              actionType: StageAction.ReturnToPreviousStage,
                              title: pickLang(lang, 'إرجاع لمرحلة سابقة', 'Return to Previous Stage', 'Retourner à étape précédente'),
                              needsReason: true,
                            })
                          }
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                        >
                          <ArrowBendUpLeft size={12} /> {pickLang(lang, 'إرجاع', 'Return', 'Retour')}
                        </button>
                      </>
                    )}

                    {c.isOnHold ? (
                      <button
                        type="button"
                        disabled={stageActionMutation.isPending}
                        onClick={() =>
                          stageActionMutation.mutate({
                            caseId: c.caseId,
                            stageId: c.currentStageId,
                            payload: { actionType: StageAction.ReleaseHold },
                          })
                        }
                        className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      >
                        <Clock size={12} /> {pickLang(lang, 'فك التعليق', 'Release Hold', 'Reprendre')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setActionModal({
                            card: c,
                            actionType: StageAction.PutOnHold,
                            title: pickLang(lang, 'تعليق الحالة (On Hold)', 'Put on Hold', 'Mettre en attente'),
                            needsReason: true,
                          })
                        }
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      >
                        <Clock size={12} /> {pickLang(lang, 'تعليق', 'Hold', 'Attente')}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setActionModal({
                          card: c,
                          actionType: StageAction.AddNote,
                          title: pickLang(lang, 'إضافة ملاحظة للمرحلة', 'Add Stage Note', 'Ajouter une note'),
                          needsReason: false,
                        })
                      }
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                    >
                      <NotePencil size={12} /> {pickLang(lang, 'ملاحظة', 'Note', 'Note')}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setActionModal({
                          card: c,
                          actionType: StageAction.ReportProblem,
                          title: pickLang(lang, 'الإبلاغ عن مشكلة', 'Report Problem', 'Signaler un problème'),
                          needsReason: true,
                        })
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
                    >
                      <WarningOctagon size={12} /> {pickLang(lang, 'بلاغ مشكلة', 'Report', 'Signaler')}
                    </button>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          )}
        </>
      )}

      {/* Action Reason / Note Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setActionModal(null)}>
          <div className="card-surface w-full max-w-md space-y-3 rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">{actionModal.title} — {actionModal.card.caseNumber}</h3>
              <button type="button" onClick={() => setActionModal(null)} className="cursor-pointer"><X size={16} /></button>
            </div>
            {actionModal.needsReason && (
              <div>
                <label className="mb-1 block text-xs font-bold">{pickLang(lang, 'السبب (إجباري) *', 'Reason (required) *', 'Motif (obligatoire) *')}</label>
                <textarea rows={3} value={actionReason} onChange={(e) => setActionReason(e.target.value)} className={`w-full ${inputCls}`} style={inputStyle} />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold">{pickLang(lang, 'ملاحظات إضافية', 'Notes', 'Notes')}</label>
              <textarea rows={2} value={actionNotes} onChange={(e) => setActionNotes(e.target.value)} className={`w-full ${inputCls}`} style={inputStyle} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActionModal(null)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                disabled={(actionModal.needsReason && !actionReason.trim()) || (!actionModal.needsReason && !actionNotes.trim()) || stageActionMutation.isPending}
                onClick={() =>
                  stageActionMutation.mutate({
                    caseId: actionModal.card.caseId,
                    stageId: actionModal.card.currentStageId,
                    payload: {
                      actionType: actionModal.actionType,
                      reason: actionReason.trim() || null,
                      notes: actionNotes.trim() || null,
                    },
                  })
                }
                className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {pickLang(lang, 'تنفيذ', 'Submit', 'Valider')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
