import { useCallback, useState, type FormEvent } from 'react'
import { MAX_UPLOAD_BYTES, fmtDate, pickLang } from '../api/enums'
import { Eye } from '../components/icons'
import { Card } from '../components/ui/Card'
import { useAuth } from '../context/useAuth'
import { translations, type Lang } from '../i18n/translations'
import { CasePartiesCard } from '../features/new-case/components/CasePartiesCard'
import { NotesAndAttachments } from '../features/new-case/components/NotesAndAttachments'
import { PriceSummary } from '../features/new-case/components/PriceSummary'
import { QuickAddServiceDialog, QuickAddStageDialog } from '../features/new-case/components/QuickAddCatalogDialogs'
import { QuickAddBranchDialog, QuickAddDoctorDialog } from '../features/new-case/components/QuickAddDoctorDialogs'
import { StagePicker } from '../features/new-case/components/StagePicker'
import { SubmitBar } from '../features/new-case/components/SubmitBar'
import { useCaseDraft } from '../features/new-case/hooks/useCaseDraft'
import { useCreateCase } from '../features/new-case/hooks/useCreateCase'
import { useDoctorSelection } from '../features/new-case/hooks/useDoctorSelection'
import { useDoctorPrices, useNewCaseLookups } from '../features/new-case/hooks/useNewCaseLookups'
import { useDeleteStage } from '../features/new-case/hooks/useQuickAdd'
import { useStageSelection } from '../features/new-case/hooks/useStageSelection'
import { computeCaseTotals } from '../features/new-case/intake'
import type { LabProductionStageDto, PrintJob, StatusMessage } from '../features/new-case/types'
import { TeethCard } from '../features/new-case/components/TeethCard'

/** Lets the success message show before the screen moves to the new case. */
const OPEN_CASE_DELAY_MS = 750

type QuickDialog = 'doctor' | 'branch' | 'service' | 'stage' | null

interface NewCaseViewProps {
  lang: Lang
  onCaseCreated: (caseId: string) => void
}

export function NewCaseView({ lang, onCaseCreated }: NewCaseViewProps) {
  const t = translations[lang]
  const { user } = useAuth()
  // Same rule the server enforces on InitialTechnicianId (StageAssignment policy).
  const canAssignTech = ['LabOwner', 'LabManager', 'Supervisor'].includes(user?.role ?? '') || Boolean(user?.permissions?.canAssignTechnicians)
  const isOwnerOrManager = user?.role === 'LabOwner' || user?.role === 'LabManager'

  const [todayIso] = useState(() => fmtDate(new Date().toISOString()))
  const [dialog, setDialog] = useState<QuickDialog>(null)
  const [status, setStatus] = useState<StatusMessage | null>(null)
  const closeDialog = () => setDialog(null)

  const { draft, update, clearAfterSave } = useCaseDraft()
  const lookups = useNewCaseLookups(canAssignTech)
  const selection = useDoctorSelection(lookups.doctors)
  const doctorPrices = useDoctorPrices(selection.doctorId)
  const stages = useStageSelection(lookups.loadedStages, lookups.labStages, draft.isMockup)

  const { services } = lookups
  // Until the user chooses, the first real (non-mockup) service is picked.
  if (!draft.serviceId && services.length > 0) update({ serviceId: (services.find((s) => !s.isMockupService) ?? services[0]).id })
  const mockupService = services.find((s) => s.isMockupService)
  const activeService = (draft.isMockup && mockupService ? mockupService : services.find((s) => s.id === draft.serviceId)) ?? services[0]

  const priceRow = doctorPrices?.find((p) => p.labServiceId === activeService?.id)
  const unitPrice = priceRow?.effectivePrice ?? activeService?.defaultPrice ?? 0
  const serviceName = activeService && pickLang(lang, activeService.nameAr, activeService.nameEn)
  const totals = computeCaseTotals(unitPrice, draft.selectedTeeth.length, draft.discount, draft.deposit)

  const fail = (text: string) => setStatus({ kind: 'err', text })

  const createCase = useCreateCase(
    lang,
    (created) => {
      setStatus({
        kind: 'ok',
        text: lang === 'ar' ? `تم تسجيل الحالة ${created.caseNumber} وحفظ المخطط والملاحظات بنجاح ✓` : `Case ${created.caseNumber} saved with notes & diagram ✓`,
      })
      clearAfterSave()
      setTimeout(() => onCaseCreated(created.id), OPEN_CASE_DELAY_MS)
    },
    fail,
  )

  const deleteStage = useDeleteStage((stageId) => {
    const removed = lookups.labStages.find((s) => s.id === stageId)
    if (removed) stages.remove(removed.code)
  }, fail)

  const handleStageCreated = (created: LabProductionStageDto) => {
    stages.add(created.code)
    setStatus({
      kind: 'ok',
      text: pickLang(
        lang,
        `تمت إضافة المرحلة «${created.nameAr}» وتفعيلها تلقائياً في خط الإنتاج ✓`,
        `Stage "${created.nameEn}" added and synced to the production board ✓`,
        `Étape « ${created.nameFr ?? created.nameEn} » ajoutée à la production ✓`,
      ),
    })
  }

  const handleDiagramChange = useCallback((image: string | null, notesJson: string) => update({ diagramImage: image, diagramNotesJson: notesJson }), [update])

  const handleFilesPicked = (fileList: FileList | null) => {
    const files = Array.from(fileList ?? [])
    const oversized = files.find((f) => f.size > MAX_UPLOAD_BYTES)
    if (oversized) {
      fail(
        lang === 'ar'
          ? `الملف "${oversized.name}" أكبر من الحد الأقصى المسموح به (50 MB).`
          : `File "${oversized.name}" exceeds the 50 MB maximum upload limit.`,
      )
      return
    }
    if (files.length) update({ stagedFiles: [...draft.stagedFiles, ...files] })
  }

  const submit = (printJob: PrintJob | null) => {
    setStatus(null)
    createCase.mutate({
      submission: {
        draft,
        doctorId: selection.doctorId,
        clinicId: selection.clinicId,
        pickupAddress: selection.pickupAddress,
        service: activeService,
        stageCodes: stages.orderedCodes(),
        canAssignTech,
      },
      printJob,
    })
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit(null)
  }

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs"
        style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--border-hover)', color: 'var(--brand-teal-ink)' }}
      >
        <span className="inline-flex items-center gap-2 font-semibold">
          <Eye size={16} />
          {t.casePreviewNote}
        </span>
        <span className="font-mono-code rounded-lg bg-black/10 px-2.5 py-0.5 font-bold">{pickLang(lang, 'تذكرة A6 للحالة', 'A6 case ticket', 'Fiche A6 du cas')}</span>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        <CasePartiesCard
          lang={lang}
          todayIso={todayIso}
          draft={draft}
          update={update}
          selection={selection}
          canAssignTech={canAssignTech}
          technicians={lookups.technicians}
          onAddDoctor={() => setDialog('doctor')}
          onAddBranch={() => setDialog('branch')}
        />

        <TeethCard lang={lang} draft={draft} update={update} services={services} onAddService={() => setDialog('service')} />

        <Card className="p-4 sm:p-6 lg:col-span-7">
          <div className="space-y-4">
            <PriceSummary
              lang={lang}
              patientName={draft.patientName}
              teethCount={draft.selectedTeeth.length}
              serviceName={serviceName ?? null}
              unitPrice={unitPrice}
              isCustomRate={Boolean(priceRow?.customPrice)}
              totals={totals}
              deposit={draft.deposit}
              discount={draft.discount}
              onDepositChange={(deposit) => update({ deposit })}
              onDiscountChange={(discount) => update({ discount })}
            />

            <StagePicker
              lang={lang}
              stages={lookups.labStages}
              isActive={stages.isActive}
              onToggle={stages.toggle}
              canRemoveCustom={isOwnerOrManager}
              isRemoving={deleteStage.isPending}
              onRemove={(stageId) => deleteStage.mutate(stageId)}
              onAddStage={() => setDialog('stage')}
            />

            <NotesAndAttachments
              lang={lang}
              notes={draft.notes}
              onNotesChange={(notes) => update({ notes })}
              diagramResetKey={draft.diagramResetKey}
              onDiagramChange={handleDiagramChange}
              stagedFiles={draft.stagedFiles}
              onFilesPicked={handleFilesPicked}
              onRemoveFile={(file) => update({ stagedFiles: draft.stagedFiles.filter((f) => f !== file) })}
            />

            <SubmitBar lang={lang} isSaving={createCase.isPending} status={status} onSaveAndPrint={(kind) => submit({ kind, tab: window.open('', '_blank') })} />
          </div>
        </Card>
      </form>

      <QuickAddDoctorDialog lang={lang} open={dialog === 'doctor'} onClose={closeDialog} onCreated={selection.adoptCreatedDoctor} />
      <QuickAddBranchDialog lang={lang} doctorId={selection.doctorId} open={dialog === 'branch'} onClose={closeDialog} onCreated={selection.adoptCreatedBranch} />
      <QuickAddStageDialog lang={lang} open={dialog === 'stage'} onClose={closeDialog} onCreated={handleStageCreated} />
      <QuickAddServiceDialog
        lang={lang}
        open={dialog === 'service'}
        onClose={closeDialog}
        onCreated={(service) => update({ serviceId: service.id, isMockup: false })}
      />
    </div>
  )
}
