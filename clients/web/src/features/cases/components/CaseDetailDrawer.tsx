import { useEffect } from 'react'
import { fmtDate, pickLang } from '../../../api/enums'
import { CaseDesignsPanel } from '../../../components/CaseDesignsPanel'
import { CaseMessagesPanel } from '../../../components/CaseMessagesPanel'
import { CaseOutsourcingPanel } from '../../../components/CaseOutsourcingPanel'
import { DynamicCaseStagesPanel } from '../../../components/DynamicCaseStagesPanel'
import { PageSkeleton } from '../../../components/Skeleton'
import { useAuth } from '../../../context/useAuth'
import type { Lang } from '../../../i18n/translations'
import type { CasePermissions } from '../hooks/useCasePermissions'
import type { useCaseActions } from '../hooks/useCaseActions'
import { useCaseDetail } from '../hooks/useCaseDetail'
import type { CaseDetailDto, TechnicianSummaryDto } from '../types'
import { CaseActionsBar } from './CaseActionsBar'
import { CaseAttachmentsPanel } from './CaseAttachmentsPanel'
import { CaseDetailHeader, RemakeAttributionBanner } from './CaseDetailHeader'
import { CaseItemsAndNotes } from './CaseItemsAndNotes'
import { CaseTryInPanel } from './CaseTryInPanel'
import type { CaseDeleteTarget } from './CasesTable'

const SECTION_CLASS = 'rounded-2xl border p-4 space-y-3'
const SECTION_STYLE = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }

interface CaseDetailDrawerProps {
  lang: Lang
  caseId: string
  financeLocked: boolean
  permissions: CasePermissions
  technicians: TechnicianSummaryDto[]
  actions: ReturnType<typeof useCaseActions>
  onClose: () => void
  onNotify: (message: string) => void
  onRemake: () => void
  onEdit: () => void
  onDelete: (target: CaseDeleteTarget) => void
}

/** The panel that slides in over the list with everything about one case. */
export function CaseDetailDrawer({ lang, caseId, financeLocked, permissions, technicians, actions, onClose, onNotify, onRemake, onEdit, onDelete }: CaseDetailDrawerProps) {
  const { user } = useAuth()
  const { data: detail } = useCaseDetail(caseId)

  // Escape closes the drawer, like the dialogs elsewhere in the app.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={detail ? `${detail.caseNumber} · ${detail.patientName}` : pickLang(lang, 'تفاصيل الحالة', 'Case details', 'Détails du cas')}
        className="bento-card flex h-full w-full max-w-2xl flex-col overflow-y-auto rounded-none sm:rounded-s-3xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {!detail ? (
          <div className="py-4">
            <PageSkeleton />
          </div>
        ) : (
          // Keyed by case: opening another case resets every form inside.
          <div key={detail.id} className="space-y-5">
            <CaseDetailHeader lang={lang} detail={detail} onClose={onClose} />
            <RemakeAttributionBanner lang={lang} detail={detail} />

            <CaseActionsBar
              lang={lang}
              detail={detail}
              permissions={permissions}
              isInvoicing={actions.issueInvoice.isPending}
              isDelivering={actions.deliver.isPending}
              onPrintTicket={() => void actions.printTicket(detail.id)}
              onPrintReceipt={() => void actions.printReceipt(detail.id)}
              onIssueInvoice={() => actions.issueInvoice.mutate(detail.id)}
              onDeliver={() => actions.deliver.mutate(detail.id)}
              onRemake={onRemake}
              onEdit={onEdit}
              onDelete={() => onDelete({ id: detail.id, caseNumber: detail.caseNumber, patientName: detail.patientName })}
            />

            <CaseItemsAndNotes lang={lang} detail={detail} canSeePrices={permissions.canSeePrices} financeLocked={financeLocked} onNotify={onNotify} />

            <CaseTryInPanel lang={lang} detail={detail} onNotify={onNotify} />

            <DynamicCaseStagesPanel
              lang={lang}
              caseId={detail.id}
              workflowName={detail.workflowTemplateName}
              stages={detail.stages}
              technicians={technicians}
              canAssign={permissions.canAssign}
              isScopedTech={permissions.isScopedTech}
              currentUserId={user?.userId}
              onAssignTech={(stageId, technicianId) => actions.assignStage.mutate({ caseId: detail.id, stageId, technicianId })}
              onNotify={onNotify}
            />

            <div className={SECTION_CLASS} style={SECTION_STYLE}>
              <p className="text-xs font-bold">{pickLang(lang, 'التصميم والموافقة (Design & Approval)', 'Design & Approval', 'Conception et approbation')}</p>
              <CaseDesignsPanel
                lang={lang}
                mode="lab"
                uploadLabel={pickLang(lang, 'إرسال التصميم', 'Send Design', 'Envoyer la conception')}
                onDesignChanged={actions.invalidate}
                endpoints={{
                  list: `/api/v1/cases/${detail.id}/designs`,
                  upload: `/api/v1/cases/${detail.id}/designs`,
                  download: (id) => `/api/v1/cases/${detail.id}/designs/${id}/download`,
                  sendForApproval: (id) => `/api/v1/cases/${detail.id}/designs/${id}/send`,
                  addComment: (id) => `/api/v1/cases/${detail.id}/designs/${id}/comments`,
                  commentAttachment: (dId, cId) => `/api/v1/cases/${detail.id}/designs/${dId}/comments/${cId}/attachment`,
                  referenceDownload: (id) => `/api/v1/cases/${detail.id}/designs/${id}/reference`,
                }}
              />
            </div>

            <div className={SECTION_CLASS} style={SECTION_STYLE}>
              <p className="text-xs font-bold">
                {pickLang(lang, 'التواصل مع الطبيب والملاحظات الداخلية', 'Doctor Chat & Internal Lab Notes', 'Messagerie dentiste & notes internes')}
              </p>
              <CaseMessagesPanel lang={lang} caseId={detail.id} />
            </div>

            <div className={SECTION_CLASS} style={SECTION_STYLE}>
              <CaseOutsourcingPanel lang={lang} caseId={detail.id} items={detail.items} stages={detail.stages} canCreate={permissions.canAssign} />
            </div>

            <CaseAttachmentsPanel lang={lang} detail={detail} canDelete={!permissions.isScopedTech} onNotify={onNotify} />

            <CaseHistory lang={lang} history={detail.history} />
          </div>
        )}
      </div>
    </div>
  )
}

function CaseHistory({ lang, history }: { lang: Lang; history: CaseDetailDto['history'] }) {
  return (
    <div className="rounded-2xl border p-4 space-y-2" style={SECTION_STYLE}>
      <p className="text-xs font-bold">{lang === 'ar' ? 'سجل الحركات (Audit Trail)' : 'Case Timeline'}</p>
      {history.map((h) => (
        <div key={h.id} className="flex items-center justify-between gap-2 text-[11px]">
          <span>
            <strong>{h.actorName}</strong> · {h.action} {h.details ? `— ${h.details}` : ''}
          </span>
          <span className="font-num shrink-0" style={{ color: 'var(--ink-muted)' }}>
            {fmtDate(h.createdAtUtc)}
          </span>
        </div>
      ))}
    </div>
  )
}
