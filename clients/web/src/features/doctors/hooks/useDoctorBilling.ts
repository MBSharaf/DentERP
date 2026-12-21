import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../../api/client'
import { openInvoicePdf } from '../../../api/documents'
import { pickLang } from '../../../api/enums'
import { useOnValueChange } from '../../../hooks/useOnValueChange'
import type { Lang } from '../../../i18n/translations'
import type { DoctorCaseDto, IssuedInvoice } from '../types'

/** Opening the PDF is a convenience after issuing; a blocked tab must not look like a failed invoice. */
async function openIssuedPdf(invoiceId: string, lang: Lang) {
  try {
    await openInvoicePdf(invoiceId, 'invoice', lang)
  } catch {
    // The invoice is issued; it can be opened again from the invoices tab.
  }
}

/**
 * Ticking uninvoiced cases and issuing invoices for them. The ticks clear whenever the doctor
 * or the listed cases change, so an invoice never includes a case that is no longer on screen.
 */
export function useDoctorBilling(doctorId: string, cases: DoctorCaseDto[], lang: Lang, notify: (message: string) => void) {
  const queryClient = useQueryClient()
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  useOnValueChange(cases, () => setSelectedIds([]))

  const uninvoiced = cases.filter((c) => !c.invoiceId)
  /** The ticked cases, or every uninvoiced case in the period when none is ticked. */
  const billableIds = selectedIds.length > 0 ? selectedIds : uninvoiced.map((c) => c.id)
  const billableTotal = cases.filter((c) => billableIds.includes(c.id)).reduce((sum, c) => sum + (c.totalAmount ?? 0), 0)
  const allTicked = uninvoiced.length > 0 && selectedIds.length === uninvoiced.length

  const refresh = () => {
    ;['doctor-cases', 'doctor-invoices'].forEach((key) => void queryClient.invalidateQueries({ queryKey: [key, doctorId] }))
    ;['doctors', 'invoices', 'dashboard-executive'].forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] }))
  }
  const failed = (err: unknown) => notify(err instanceof Error && err.message ? err.message : pickLang(lang, 'ما قدرناش نصدر الفاتورة.', 'Billing failed'))

  const consolidated = useMutation({
    mutationFn: (caseIds: string[]) =>
      authedJson<IssuedInvoice>('/api/v1/invoices/consolidated', { method: 'POST', body: JSON.stringify({ doctorId, caseIds }) }),
    onSuccess: async (inv) => {
      setSelectedIds([])
      refresh()
      notify(
        pickLang(
          lang,
          `تم إصدار الفاتورة المجمّعة ${inv.invoiceNumber} — وتظل متاحة دائماً لإعادة التحميل!`,
          `Consolidated Invoice ${inv.invoiceNumber} issued — always available to re-download!`,
        ),
      )
      await openIssuedPdf(inv.id, lang)
    },
    onError: failed,
  })

  const single = useMutation({
    mutationFn: (caseId: string) => authedJson<IssuedInvoice>('/api/v1/invoices/single-case', { method: 'POST', body: JSON.stringify({ caseId }) }),
    onSuccess: async (inv) => {
      refresh()
      notify(pickLang(lang, `تم إصدار الفاتورة ${inv.invoiceNumber}`, `Issued ${inv.invoiceNumber}`))
      await openIssuedPdf(inv.id, lang)
    },
    onError: failed,
  })

  return {
    selectedIds,
    toggle: (id: string) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
    toggleAll: () => setSelectedIds(allTicked ? [] : uninvoiced.map((c) => c.id)),
    clear: () => setSelectedIds([]),
    allTicked,
    uninvoiced,
    billableIds,
    billableTotal,
    consolidated,
    single,
  }
}
