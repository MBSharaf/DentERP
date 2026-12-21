import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authedFetch, authedJson } from '../../../api/client'
import { DeliveryMethod, ProductionStage } from '../../../api/enums'
import { openCaseReceipt, openCaseTicket } from '../../../api/documents'
import { serializeOdontogramState } from '../../../components/odontogramState'
import type { Lang } from '../../../i18n/translations'
import { attachmentCategoryFor } from '../intake'
import type { CreatedCaseResponse, LabServiceDto, PrintJob } from '../types'
import type { CaseDraft } from './useCaseDraft'

export interface CaseSubmission {
  draft: CaseDraft
  doctorId: string
  clinicId: string
  pickupAddress: string
  service: LabServiceDto | undefined
  stageCodes: string[]
  /** Only sent when the user may assign technicians (the server enforces the same rule). */
  canAssignTech: boolean
}

function validationError(lang: Lang, s: CaseSubmission): string | null {
  const ar = lang === 'ar'
  if (!s.doctorId) return ar ? 'اختر الدكتور أولاً' : 'Select a doctor first'
  if (!s.draft.patientName.trim()) return ar ? 'اكتب اسم المريض' : 'Patient name is required'
  if (!s.service) return ar ? 'اختر نوع التركيبة' : 'Select a restoration service'
  if (s.draft.selectedTeeth.length === 0) return ar ? 'حدد سناً واحداً على الأقل من خريطة الأسنان' : 'Select at least one tooth'
  return null
}

function casePayload(s: CaseSubmission, service: LabServiceDto) {
  const { draft } = s
  return {
    doctorId: s.doctorId,
    clinicId: s.clinicId || null,
    patientName: draft.patientName.trim(),
    impressionMode: draft.impression,
    deliveryMethod: DeliveryMethod.LabCourier,
    pickupAddress: s.pickupAddress.trim(),
    dueDateUtc: new Date(`${draft.dueDate}T12:00:00Z`).toISOString(),
    isUrgent: draft.isUrgent,
    isMockup: draft.isMockup,
    notes: draft.notes.trim(),
    discountAmount: draft.discount,
    advanceDepositAmount: draft.deposit,
    items: [
      {
        labServiceId: service.id,
        toothNumbersCsv: draft.selectedTeeth.join(', '),
        shade: draft.shade,
        odontogramJson: serializeOdontogramState(draft.odontogram),
      },
    ],
    stages: draft.isMockup ? [ProductionStage.Design] : null,
    stageCodes: draft.isMockup ? null : s.stageCodes,
    workflowTemplateId: null,
    shadeDiagramImageBase64: draft.diagramImage,
    shadeDiagramNotesJson: draft.diagramNotesJson || null,
    initialTechnicianId: s.canAssignTech && draft.initialTechId ? draft.initialTechId : null,
  }
}

function uploadAttachments(caseId: string, files: File[]) {
  return Promise.all(
    files.map((file) => {
      const form = new FormData()
      form.append('file', file)
      form.append('category', String(attachmentCategoryFor(file.name)))
      return authedFetch(`/api/v1/cases/${caseId}/attachments`, { method: 'POST', body: form })
    }),
  )
}

/** A failed print leaves the case saved; the user can print again from the cases screen. */
async function openPrint(printJob: PrintJob, caseId: string, lang: Lang) {
  const open = printJob.kind === 'receipt' ? openCaseReceipt : openCaseTicket
  try {
    await open(caseId, lang, printJob.tab)
  } catch {
    // Ignored on purpose: see above.
  }
}

interface CreateCaseVariables {
  submission: CaseSubmission
  printJob: PrintJob | null
}

/** Registers the case, uploads its staged files in parallel, then opens the requested print. */
export function useCreateCase(lang: Lang, onCreated: (created: CreatedCaseResponse) => void, onFailed: (message: string) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ submission, printJob }: CreateCaseVariables) => {
      const problem = validationError(lang, submission)
      if (problem || !submission.service) throw new Error(problem ?? '')

      const created = await authedJson<CreatedCaseResponse>('/api/v1/cases', {
        method: 'POST',
        body: JSON.stringify(casePayload(submission, submission.service)),
      })
      if (submission.draft.stagedFiles.length > 0) await uploadAttachments(created.id, submission.draft.stagedFiles)
      return { created, printJob }
    },
    onSuccess: ({ created, printJob }) => {
      void queryClient.invalidateQueries({ queryKey: ['cases'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      if (printJob?.tab) void openPrint(printJob, created.id, lang)
      onCreated(created)
    },
    onError: (err, { printJob }) => {
      printJob?.tab?.close()
      onFailed(err instanceof Error ? err.message : 'Failed to create case')
    },
  })
}
