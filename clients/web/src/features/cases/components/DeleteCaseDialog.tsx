import { pickLang } from '../../../api/enums'
import { Button } from '../../../components/ui/Button'
import { Modal } from '../../../components/ui/Modal'
import type { Lang } from '../../../i18n/translations'
import type { CaseDeleteTarget } from './CasesTable'

interface DeleteCaseDialogProps {
  lang: Lang
  target: CaseDeleteTarget | null
  isDeleting: boolean
  onCancel: () => void
  onConfirm: (target: CaseDeleteTarget) => void
}

export function DeleteCaseDialog({ lang, target, isDeleting, onCancel, onConfirm }: DeleteCaseDialogProps) {
  return (
    <Modal
      open={target !== null}
      onClose={onCancel}
      dismissible={!isDeleting}
      size="sm"
      title={pickLang(lang, 'تأكيد حذف الحالة', 'Confirm Case Deletion', 'Confirmer la suppression')}
      footer={
        <>
          <Button onClick={onCancel}>{pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}</Button>
          <Button variant="danger" loading={isDeleting} onClick={() => target && onConfirm(target)}>
            {pickLang(lang, 'نعم، حذف الحالة', 'Yes, Delete Case', 'Supprimer')}
          </Button>
        </>
      }
    >
      <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
        {pickLang(
          lang,
          `هل أنت متأكد من حذف الحالة ${target?.caseNumber ?? ''} (${target?.patientName ?? ''})؟ لا يمكن حذف حالة مرتبطة بفاتورة صادرة إلا بعد إلغاء الفاتورة.`,
          `Are you sure you want to delete case ${target?.caseNumber ?? ''} (${target?.patientName ?? ''})? Invoiced cases must have their invoice voided first.`,
        )}
      </p>
    </Modal>
  )
}
