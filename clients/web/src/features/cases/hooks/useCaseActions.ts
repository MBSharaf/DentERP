import { useMutation } from '@tanstack/react-query'
import { authedJson } from '../../../api/client'
import { openCaseReceipt, openCaseTicket, openInvoicePdf } from '../../../api/documents'
import { pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import type { CaseDetailDto } from '../types'
import { useInvalidateCaseData } from './useInvalidateCaseData'

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

interface UseCaseActionsOptions {
  lang: Lang
  onNotify: (message: string) => void
  /** Called after a case is deleted, with its number. */
  onDeleted: (caseNumber: string) => void
}

/** Actions on a whole case: assign a stage, deliver, invoice, delete, and print its documents. */
export function useCaseActions({ lang, onNotify, onDeleted }: UseCaseActionsOptions) {
  const invalidate = useInvalidateCaseData()

  const assignStage = useMutation({
    mutationFn: ({ caseId, stageId, technicianId }: { caseId: string; stageId: string; technicianId: string | null }) =>
      authedJson<CaseDetailDto>(`/api/v1/cases/${caseId}/stages/${stageId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ technicianId }),
      }),
    onSuccess: () => {
      invalidate()
      onNotify(lang === 'ar' ? 'تم تعيين الفني على المرحلة بنجاح.' : 'Technician assigned to stage.')
    },
    onError: (err) => onNotify(errorText(err, 'Assign error')),
  })

  const deliver = useMutation({
    mutationFn: (caseId: string) =>
      authedJson<CaseDetailDto>(`/api/v1/cases/${caseId}/delivery`, {
        method: 'PATCH',
        body: JSON.stringify({ note: lang === 'ar' ? 'تم التسليم للعيادة' : 'Delivered to clinic' }),
      }),
    onSuccess: () => {
      invalidate()
      onNotify(lang === 'ar' ? 'تم تسجيل تسليم الحالة بنجاح.' : 'Case marked as delivered.')
    },
  })

  const issueInvoice = useMutation({
    mutationFn: (caseId: string) =>
      authedJson<{ id: string; invoiceNumber: string }>('/api/v1/invoices/single-case', {
        method: 'POST',
        body: JSON.stringify({ caseId }),
      }),
    onSuccess: async (invoice) => {
      invalidate()
      onNotify(
        lang === 'ar'
          ? `تم إصدار الفاتورة ${invoice.invoiceNumber} — جاري فتح الإيصال...`
          : `Invoice ${invoice.invoiceNumber} issued — opening the receipt...`,
      )
      await openInvoicePdf(invoice.id, 'receipt', lang)
    },
    onError: (err) => onNotify(errorText(err, 'Error')),
  })

  const deleteCase = useMutation({
    mutationFn: ({ caseId }: { caseId: string; caseNumber: string }) => authedJson(`/api/v1/cases/${caseId}`, { method: 'DELETE' }),
    onSuccess: (_, { caseNumber }) => {
      onDeleted(caseNumber)
      invalidate()
      onNotify(pickLang(lang, `تم حذف الحالة ${caseNumber} بنجاح ✓`, `Case ${caseNumber} deleted ✓`, `Dossier ${caseNumber} supprimé ✓`))
    },
    onError: (err) => onNotify(errorText(err, 'Delete failed')),
  })

  const printTicket = async (caseId: string) => {
    try {
      await openCaseTicket(caseId, lang)
    } catch (err) {
      onNotify(errorText(err, 'Error'))
    }
  }

  const printReceipt = async (caseId: string) => {
    try {
      await openCaseReceipt(caseId, lang)
    } catch (err) {
      onNotify(errorText(err, 'Receipt failed'))
    }
  }

  return { assignStage, deliver, issueInvoice, deleteCase, printTicket, printReceipt, invalidate }
}
