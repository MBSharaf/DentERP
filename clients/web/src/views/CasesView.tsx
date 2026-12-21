import { useCallback, useState } from 'react'
import { pickLang } from '../api/enums'
import { AdvancedRemakeModal } from '../components/AdvancedRemakeModal'
import { EditCaseModal } from '../components/EditCaseModal'
import { PaginationBar } from '../components/PaginationBar'
import { CaseCardList } from '../features/cases/components/CaseCardList'
import { CaseDetailDrawer } from '../features/cases/components/CaseDetailDrawer'
import { CasesFilterBar } from '../features/cases/components/CasesFilterBar'
import { CasesTable, type CaseDeleteTarget } from '../features/cases/components/CasesTable'
import { DeleteCaseDialog } from '../features/cases/components/DeleteCaseDialog'
import { TechnicianWorkspaceBanner } from '../features/cases/components/TechnicianWorkspaceBanner'
import { useCaseActions } from '../features/cases/hooks/useCaseActions'
import { useCaseDetail, useLabTechnicians } from '../features/cases/hooks/useCaseDetail'
import { useCasePermissions } from '../features/cases/hooks/useCasePermissions'
import { CASES_PAGE_SIZE, useCasesList } from '../features/cases/hooks/useCasesList'
import { useOnValueChange } from '../hooks/useOnValueChange'
import { useTimedMessage } from '../hooks/useTimedMessage'
import type { Lang } from '../i18n/translations'

interface CasesViewProps {
  lang: Lang
  financeLocked: boolean
  /** Opens straight on this case (from search, the dashboard or a link). */
  initialCaseId?: string | null
  /** Together with initialCaseId: open its edit form too. */
  initialOpenEdit?: boolean
  onClearInitialCase?: () => void
  onOpenNewCase: () => void
}

/** The lab's case list with filters, and the drawer and dialogs that work on one case. */
export function CasesView({ lang, financeLocked, initialCaseId, initialOpenEdit, onClearInitialCase, onOpenNewCase }: CasesViewProps) {
  const permissions = useCasePermissions()
  const list = useCasesList()
  const [toast, showToast] = useTimedMessage()

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(initialCaseId ?? null)
  const [editOpen, setEditOpen] = useState(false)
  const [remakeOpen, setRemakeOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<CaseDeleteTarget | null>(null)

  useOnValueChange(`${initialCaseId}|${initialOpenEdit}|${permissions.canEditCase}`, () => {
    if (!initialCaseId) return
    setSelectedCaseId(initialCaseId)
    if (initialOpenEdit && permissions.canEditCase) setEditOpen(true)
  })

  const closeCase = useCallback(() => {
    setSelectedCaseId(null)
    onClearInitialCase?.()
  }, [onClearInitialCase])

  const actions = useCaseActions({
    lang,
    onNotify: showToast,
    onDeleted: () => {
      setDeleteTarget(null)
      closeCase()
    },
  })

  const detail = useCaseDetail(selectedCaseId).data
  const technicians = useLabTechnicians(permissions.canAssign).data ?? []

  const listProps = {
    lang,
    cases: list.cases,
    isLoading: list.isLoading,
    isScopedTech: permissions.isScopedTech,
    canSeePrices: permissions.canSeePrices,
    financeLocked,
    onOpen: setSelectedCaseId,
    onPrintTicket: (caseId: string) => void actions.printTicket(caseId),
    onPrintReceipt: (caseId: string) => void actions.printReceipt(caseId),
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div
          role="status"
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          {toast}
        </div>
      )}

      {permissions.isScopedTech && (
        <TechnicianWorkspaceBanner
          lang={lang}
          remakeCount={list.remakeCount}
          onToggleRemakes={() => list.updateFilters({ remakeOnly: !list.filters.remakeOnly })}
        />
      )}

      <CasesFilterBar
        lang={lang}
        filters={list.filters}
        onChange={list.updateFilters}
        remakeCount={list.remakeCount}
        showBillingFilter={permissions.canSeePrices}
        onOpenNewCase={permissions.canCreate ? onOpenNewCase : undefined}
      />

      <CaseCardList {...listProps} />
      <CasesTable
        {...listProps}
        canEditCase={permissions.canEditCase}
        canDeleteCase={permissions.canDeleteCase}
        onEdit={(caseId) => {
          setSelectedCaseId(caseId)
          setEditOpen(true)
        }}
        onDelete={setDeleteTarget}
      />

      <PaginationBar
        lang={lang}
        page={list.page}
        pageSize={CASES_PAGE_SIZE}
        totalCount={list.totalCount}
        onPageChange={list.setPage}
        isFetching={list.isFetching}
      />

      {selectedCaseId && (
        <CaseDetailDrawer
          lang={lang}
          caseId={selectedCaseId}
          financeLocked={financeLocked}
          permissions={permissions}
          technicians={technicians}
          actions={actions}
          onClose={closeCase}
          onNotify={showToast}
          onRemake={() => setRemakeOpen(true)}
          onEdit={() => setEditOpen(true)}
          onDelete={setDeleteTarget}
        />
      )}

      {editOpen && detail && permissions.canEditCase && (
        <EditCaseModal
          lang={lang}
          detail={detail}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false)
            actions.invalidate()
            showToast(pickLang(lang, 'تم تحديث تفاصيل الحالة بنجاح ✓', 'Case updated successfully ✓', 'Dossier mis à jour ✓'))
          }}
        />
      )}

      <DeleteCaseDialog
        lang={lang}
        target={deleteTarget}
        isDeleting={actions.deleteCase.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={(target) => actions.deleteCase.mutate({ caseId: target.id, caseNumber: target.caseNumber })}
      />

      {remakeOpen && detail && (
        <AdvancedRemakeModal
          lang={lang}
          caseId={detail.id}
          caseNumber={detail.caseNumber}
          items={detail.items}
          technicians={technicians}
          onClose={() => setRemakeOpen(false)}
          onSuccess={(createdNo) => {
            actions.invalidate()
            setRemakeOpen(false)
            showToast(
              pickLang(lang, `تم إنشاء طلب إعادة التصنيع ${createdNo} بنجاح.`, `Remake ${createdNo} created successfully.`, `Reprise ${createdNo} créée avec succès.`),
            )
          }}
        />
      )}
    </div>
  )
}
