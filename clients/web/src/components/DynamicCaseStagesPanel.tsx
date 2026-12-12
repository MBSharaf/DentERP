import {
  ArrowBendUpLeft,
  ArrowRight,
  CheckCircle,
  Clock,
  ClockCounterClockwise,
  NotePencil,
  Pause,
  Play,
  ShieldCheck,
  WarningOctagon,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { STAGE_META, STAGE_STATUS_META, fmtDate, pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'

export interface DynamicCaseStage {
  id: string
  stage: number
  sortOrder: number
  status: number
  assignedTechnicianId?: string | null
  assignedTechnicianName?: string | null
  completedByUserName?: string | null
  notes: string
  completedAtUtc?: string | null
  stageCode?: string | null
  stageNameAr?: string | null
  stageNameEn?: string | null
  stageNameFr?: string | null
  departmentId?: string | null
  departmentName?: string | null
  estimatedHours?: number
  isMandatory?: boolean
  requiresManagerApproval?: boolean
  requiresDoctorApproval?: boolean
  allowReturnToPrevious?: boolean
  isPaused?: boolean
  isOnHold?: boolean
  holdReason?: string | null
  approvedByManagerName?: string | null
  approvedAtUtc?: string | null
  problemReported?: boolean
  problemDescription?: string | null
}

interface StageActionLogItem {
  id: string
  actionType: number
  fromStageName?: string | null
  toStageName?: string | null
  reason?: string | null
  notes?: string | null
  actorName: string
  createdAtUtc: string
}

interface TechOption {
  id: string
  fullName: string
  specialtyLabel: string
}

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

const ACTION_LABELS: Record<number, { ar: string; en: string; fr: string }> = {
  0: { ar: 'بدء العمل', en: 'Start Work', fr: 'Démarrage' },
  1: { ar: 'إيقاف مؤقت', en: 'Pause Work', fr: 'Pause' },
  2: { ar: 'استئناف العمل', en: 'Resume Work', fr: 'Reprise' },
  3: { ar: 'إكمال المرحلة', en: 'Complete Stage', fr: 'Étape terminée' },
  4: { ar: 'تحويل للتالي', en: 'Transfer Next', fr: 'Transfert' },
  5: { ar: 'إرجاع للسابق', en: 'Return Previous', fr: 'Retour' },
  6: { ar: 'تعليق (On Hold)', en: 'Put on Hold', fr: 'Mise en attente' },
  7: { ar: 'فك التعليق', en: 'Release Hold', fr: 'Reprise attente' },
  8: { ar: 'إضافة ملاحظة', en: 'Add Note', fr: 'Note ajoutée' },
  9: { ar: 'رفع ملفات', en: 'Upload Files', fr: 'Fichiers envoyés' },
  10: { ar: 'بلاغ مشكلة', en: 'Report Problem', fr: 'Problème signalé' },
  11: { ar: 'موافقة المدير', en: 'Manager Approve', fr: 'Validation Resp.' },
}

export function DynamicCaseStagesPanel({
  lang,
  caseId,
  workflowName,
  stages,
  technicians,
  canAssign,
  isScopedTech,
  currentUserId,
  onAssignTech,
  onNotify,
}: {
  lang: Lang
  caseId: string
  workflowName?: string | null
  stages: DynamicCaseStage[]
  technicians: TechOption[]
  canAssign: boolean
  isScopedTech: boolean
  currentUserId?: string | null
  onAssignTech: (stageId: string, techId: string | null) => void
  onNotify: (msg: string) => void
}) {
  const queryClient = useQueryClient()
  const [showLogs, setShowLogs] = useState(false)
  const [modal, setModal] = useState<{
    stageId: string
    stageName: string
    actionType: number
    needsReason: boolean
    title: string
  } | null>(null)
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')

  const logsQuery = useQuery({
    queryKey: ['case-stage-logs', caseId],
    queryFn: () => authedJson<StageActionLogItem[]>(`/api/v1/cases/${caseId}/stage-logs`),
    enabled: showLogs,
  })

  const actionMutation = useMutation({
    mutationFn: ({ stageId, payload }: { stageId: string; payload: Record<string, unknown> }) =>
      authedJson(`/api/v1/cases/${caseId}/stages/${stageId}/action`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    // Optimistic UI: instantly reflect stage status change (Start / Pause / Hold / Complete) before server replies
    onMutate: async ({ stageId, payload }) => {
      const detailKey = ['case-detail', caseId]
      await queryClient.cancelQueries({ queryKey: detailKey })
      const prev = queryClient.getQueryData<{ stages: DynamicCaseStage[] } & Record<string, unknown>>(detailKey)
      const actionType = Number(payload.actionType)
      if (prev && Array.isArray(prev.stages)) {
        const nextStages = prev.stages.map((st) => {
          if (st.id !== stageId) return st
          if (actionType === StageAction.StartWork || actionType === StageAction.ResumeWork)
            return { ...st, status: 1, isPaused: false, isOnHold: false }
          if (actionType === StageAction.PauseWork) return { ...st, status: 5, isPaused: true }
          if (actionType === StageAction.PutOnHold) return { ...st, status: 6, isOnHold: true }
          if (actionType === StageAction.ReleaseHold) return { ...st, status: 1, isOnHold: false }
          if (actionType === StageAction.CompleteStage || actionType === StageAction.TransferToNextStage)
            return { ...st, status: 2, isPaused: false, isOnHold: false }
          return st
        })
        queryClient.setQueryData(detailKey, { ...prev, stages: nextStages })
      }
      return { prev, detailKey }
    },
    onSuccess: () => {
      setModal(null)
      setReason('')
      setNotes('')
      onNotify(pickLang(lang, 'تم تنفيذ إجراء المرحلة بنجاح ✓', 'Stage action completed ✓', 'Action enregistrée ✓'))
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(ctx.detailKey, ctx.prev)
      onNotify(e instanceof Error ? e.message : 'Error')
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['case-detail', caseId] })
      void queryClient.invalidateQueries({ queryKey: ['cases'] })
      void queryClient.invalidateQueries({ queryKey: ['case-stage-logs', caseId] })
      void queryClient.invalidateQueries({ queryKey: ['dept-dashboard'] })
    },
  })

  return (
    <div className="space-y-3 rounded-2xl border p-4" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold">
            {pickLang(lang, 'مسار التصنيع وإجراءات المراحل', 'Dynamic Production Pipeline & Stage Actions', 'Flux de Production et Actions')}
          </p>
          {workflowName && (
            <p className="text-[10px]" style={{ color: 'var(--brand-teal-ink)' }}>
              {pickLang(lang, 'المسار المحفوظ للحالة:', 'Workflow Snapshot:', 'Flux capturé :')} {workflowName}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowLogs((p) => !p)}
          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
        >
          <ClockCounterClockwise size={13} />
          {pickLang(lang, 'سجل إجراءات المراحل', 'Stage Action Logs', 'Journal des étapes')}
        </button>
      </div>

      <div className="space-y-2">
        {stages.map((st) => {
          const fallbackMeta = STAGE_META[st.stage] ?? { ar: `مرحلة ${st.sortOrder}`, en: `Stage ${st.sortOrder}`, fr: `Étape ${st.sortOrder}` }
          const stageTitle = pickLang(
            lang,
            st.stageNameAr || fallbackMeta.ar,
            st.stageNameEn || fallbackMeta.en,
            st.stageNameFr || st.stageNameEn || fallbackMeta.fr,
          )
          const statusMeta = STAGE_STATUS_META[st.status] ?? STAGE_STATUS_META[0]
          const isAssignedToMe = Boolean(currentUserId && st.assignedTechnicianId === currentUserId)
          const canAct = canAssign || isAssignedToMe || !isScopedTech

          return (
            <div
              key={st.id}
              className="space-y-2 rounded-xl border p-3 text-xs"
              style={{
                backgroundColor: isAssignedToMe ? 'var(--bg-teal-tint)' : 'var(--bg-surface-solid)',
                borderColor: st.problemReported
                  ? 'var(--accent-coral)'
                  : isAssignedToMe
                    ? 'var(--brand-teal)'
                    : 'var(--border-hairline)',
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: 'var(--brand-teal-solid)' }}>
                      {st.sortOrder}
                    </span>
                    <span className="font-bold">{stageTitle}</span>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: statusMeta.bg, color: statusMeta.fg }}>
                      {pickLang(lang, statusMeta.ar, statusMeta.en, statusMeta.fr)}
                    </span>
                    {st.departmentName && (
                      <span className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--ink-secondary)' }}>
                        {st.departmentName}
                      </span>
                    )}
                    {st.isMandatory && (
                      <span className="text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>• {pickLang(lang, 'إلزامي', 'Mandatory', 'Obligatoire')}</span>
                    )}
                    {st.requiresManagerApproval && (
                      <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.approvedAtUtc ? 'var(--semantic-success-bg)' : 'var(--semantic-warning-bg)', color: st.approvedAtUtc ? 'var(--semantic-success)' : 'var(--semantic-warning)' }}>
                        {st.approvedAtUtc
                          ? pickLang(lang, `معتمدة (${st.approvedByManagerName})`, `Approved (${st.approvedByManagerName})`, `Validée (${st.approvedByManagerName})`)
                          : pickLang(lang, 'تحتاج موافقة المدير', 'Needs Mgr Approval', 'Validation Resp.')}
                      </span>
                    )}
                    {st.requiresDoctorApproval && (
                      <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                        {pickLang(lang, 'موافقة الطبيب', 'Doctor Approval', 'Validation Praticien')}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {canAssign ? (
                      <select
                        value={st.assignedTechnicianId ?? ''}
                        onChange={(e) => onAssignTech(st.id, e.target.value || null)}
                        className="rounded-lg border px-2 py-0.5 text-[11px] font-semibold outline-none"
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      >
                        <option value="">{pickLang(lang, '— تعيين فني —', '— Assign Technician —', '— Affecter prothésiste —')}</option>
                        {technicians.map((tech) => (
                          <option key={tech.id} value={tech.id}>
                            {tech.fullName} {tech.specialtyLabel ? `(${tech.specialtyLabel})` : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      st.assignedTechnicianName && (
                        <span>{pickLang(lang, 'الفني:', 'Tech:', 'Prothésiste :')} {st.assignedTechnicianName}</span>
                      )
                    )}
                    {st.completedByUserName && (
                      <span style={{ color: 'var(--semantic-success)' }}>
                        ✓ {st.completedByUserName}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {st.notes && (
                <p className="whitespace-pre-line rounded-lg px-2 py-1 text-[11px]" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--ink-secondary)' }}>
                  {st.notes}
                </p>
              )}

              {st.isOnHold && st.holdReason && (
                <p className="rounded-lg px-2 py-1 text-[11px] font-semibold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
                  On Hold: {st.holdReason}
                </p>
              )}

              {st.problemReported && st.problemDescription && (
                <p className="rounded-lg px-2 py-1 text-[11px] font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                  {pickLang(lang, 'مشكلة:', 'Problem:', 'Problème :')} {st.problemDescription}
                </p>
              )}

              {canAct && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(st.status === 0 || st.isPaused) && !st.isOnHold && (
                    <button
                      type="button"
                      disabled={actionMutation.isPending}
                      onClick={() => actionMutation.mutate({ stageId: st.id, payload: { actionType: st.isPaused ? StageAction.ResumeWork : StageAction.StartWork } })}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                    >
                      <Play weight="fill" size={11} style={{ color: 'var(--brand-teal-ink)' }} />
                      {st.isPaused ? pickLang(lang, 'استئناف', 'Resume', 'Reprendre') : pickLang(lang, 'بدء', 'Start', 'Démarrer')}
                    </button>
                  )}

                  {st.status === 1 && !st.isPaused && (
                    <button
                      type="button"
                      disabled={actionMutation.isPending}
                      onClick={() => actionMutation.mutate({ stageId: st.id, payload: { actionType: StageAction.PauseWork } })}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                    >
                      <Pause size={11} /> {pickLang(lang, 'إيقاف مؤقت', 'Pause', 'Pause')}
                    </button>
                  )}

                  {st.requiresManagerApproval && !st.approvedAtUtc && canAssign && (
                    <button
                      type="button"
                      disabled={actionMutation.isPending}
                      onClick={() => actionMutation.mutate({ stageId: st.id, payload: { actionType: StageAction.ManagerApprove } })}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                      style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}
                    >
                      <ShieldCheck weight="fill" size={11} /> {pickLang(lang, 'اعتماد المدير', 'Approve', 'Valider')}
                    </button>
                  )}

                  {st.status !== 2 && !st.isOnHold && (
                    <>
                      <button
                        type="button"
                        disabled={actionMutation.isPending}
                        onClick={() => actionMutation.mutate({ stageId: st.id, payload: { actionType: StageAction.CompleteStage } })}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold text-white"
                        style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                      >
                        <CheckCircle weight="fill" size={11} /> {pickLang(lang, 'إكمال', 'Complete', 'Terminer')}
                      </button>
                      <button
                        type="button"
                        disabled={actionMutation.isPending}
                        onClick={() => actionMutation.mutate({ stageId: st.id, payload: { actionType: StageAction.TransferToNextStage } })}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                      >
                        <ArrowRight size={11} /> {pickLang(lang, 'نقل للتالي', 'Next', 'Suiv.')}
                      </button>
                      {st.allowReturnToPrevious !== false && st.sortOrder > 1 && (
                        <button
                          type="button"
                          onClick={() => setModal({ stageId: st.id, stageName: stageTitle, actionType: StageAction.ReturnToPreviousStage, needsReason: true, title: pickLang(lang, 'إرجاع لمرحلة سابقة', 'Return to Previous', 'Retour') })}
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                        >
                          <ArrowBendUpLeft size={11} /> {pickLang(lang, 'إرجاع', 'Return', 'Retour')}
                        </button>
                      )}
                    </>
                  )}

                  {st.isOnHold ? (
                    <button
                      type="button"
                      disabled={actionMutation.isPending}
                      onClick={() => actionMutation.mutate({ stageId: st.id, payload: { actionType: StageAction.ReleaseHold } })}
                      className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                    >
                      <Clock size={11} /> {pickLang(lang, 'فك التعليق', 'Release', 'Reprendre')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setModal({ stageId: st.id, stageName: stageTitle, actionType: StageAction.PutOnHold, needsReason: true, title: pickLang(lang, 'تعليق الحالة (On Hold)', 'Put on Hold', 'Mettre en attente') })}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                    >
                      <Clock size={11} /> {pickLang(lang, 'تعليق', 'Hold', 'Attente')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setModal({ stageId: st.id, stageName: stageTitle, actionType: StageAction.AddNote, needsReason: false, title: pickLang(lang, 'إضافة ملاحظة', 'Add Note', 'Ajouter une note') })}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                  >
                    <NotePencil size={11} /> {pickLang(lang, 'ملاحظة', 'Note', 'Note')}
                  </button>

                  <button
                    type="button"
                    onClick={() => setModal({ stageId: st.id, stageName: stageTitle, actionType: StageAction.ReportProblem, needsReason: true, title: pickLang(lang, 'الإبلاغ عن مشكلة', 'Report Problem', 'Signaler problème') })}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                    style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
                  >
                    <WarningOctagon size={11} /> {pickLang(lang, 'مشكلة', 'Problem', 'Problème')}
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {showLogs && (
        <div className="space-y-1.5 rounded-xl border p-3 text-[11px]" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
          <p className="font-bold">{pickLang(lang, 'سجل إجراءات المراحل التفصيلي', 'Detailed Stage Action Audit Log', 'Journal détaillé des actions')}</p>
          {(logsQuery.data ?? []).length === 0 ? (
            <p style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'لا توجد إجراءات مسجلة بعد.', 'No stage actions logged yet.', 'Aucune action enregistrée.')}</p>
          ) : (
            (logsQuery.data ?? []).map((l) => {
              const lbl = ACTION_LABELS[l.actionType] ?? { ar: 'إجراء', en: 'Action', fr: 'Action' }
              return (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-1 last:border-b-0" style={{ borderColor: 'var(--border-hairline)' }}>
                  <span>
                    <strong>{l.actorName}</strong> · <span style={{ color: 'var(--brand-teal-ink)' }}>{pickLang(lang, lbl.ar, lbl.en, lbl.fr)}</span>
                    {l.fromStageName ? ` (${l.fromStageName}${l.toStageName && l.toStageName !== l.fromStageName ? ` → ${l.toStageName}` : ''})` : ''}
                    {l.reason ? ` — ${l.reason}` : ''}
                    {l.notes ? ` · ${l.notes}` : ''}
                  </span>
                  <span className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtDate(l.createdAtUtc, lang)}</span>
                </div>
              )
            })
          )}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setModal(null)}>
          <div className="card-surface w-full max-w-md space-y-3 rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black">{modal.title} — {modal.stageName}</h4>
              <button type="button" onClick={() => setModal(null)} className="cursor-pointer"><X size={16} /></button>
            </div>
            {modal.needsReason && (
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={pickLang(lang, 'اكتب السبب (إجباري)...', 'Reason (required)...', 'Motif (obligatoire)...')}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
              />
            )}
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={pickLang(lang, 'ملاحظات...', 'Notes...', 'Notes...')}
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModal(null)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                disabled={(modal.needsReason && !reason.trim()) || (!modal.needsReason && !notes.trim()) || actionMutation.isPending}
                onClick={() =>
                  actionMutation.mutate({
                    stageId: modal.stageId,
                    payload: { actionType: modal.actionType, reason: reason.trim() || null, notes: notes.trim() || null },
                  })
                }
                className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {pickLang(lang, 'تأكيد', 'Confirm', 'Confirmer')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
