import { useState } from 'react'
import { downloadAuthedFile } from '../api/client'
import { openInvoicePdf } from '../api/documents'
import { fmtMoney, pickLang } from '../api/enums'
import { Card } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { useAuth } from '../context/useAuth'
import { AddDoctorDialog, EditDoctorDialog } from '../features/doctors/components/DoctorDialogs'
import { DoctorBranchesTab } from '../features/doctors/components/DoctorBranchesTab'
import { DoctorCasesTab } from '../features/doctors/components/DoctorCasesTab'
import { DoctorDirectoryCard, DoctorMobileSwitcher } from '../features/doctors/components/DoctorDirectory'
import { DoctorHeader } from '../features/doctors/components/DoctorHeader'
import { DoctorInvoicesTab } from '../features/doctors/components/DoctorInvoicesTab'
import { DoctorPricesTab } from '../features/doctors/components/DoctorPricesTab'
import { DoctorStatementTab } from '../features/doctors/components/DoctorStatementTab'
import { DoctorTabsBar } from '../features/doctors/components/DoctorTabsBar'
import { useDoctorBilling } from '../features/doctors/hooks/useDoctorBilling'
import { useClinicBranches, useDoctorPriceDraft, useDoctorProfileMutations } from '../features/doctors/hooks/useDoctorMutations'
import { useDoctorsDirectory } from '../features/doctors/hooks/useDoctorsDirectory'
import { useDoctorWorkspace } from '../features/doctors/hooks/useDoctorWorkspace'
import type { DoctorClinicDto, DoctorTab } from '../features/doctors/types'
import { useOnValueChange } from '../hooks/useOnValueChange'
import { useTimedMessage } from '../hooks/useTimedMessage'
import type { Lang } from '../i18n/translations'

interface DoctorsViewProps {
  lang: Lang
  financeLocked: boolean
  initialDoctorId?: string | null
  onOpenCase: (caseId: string) => void
}

type OpenDialog = 'add' | 'edit' | 'bill' | null

export function DoctorsView({ lang, financeLocked, initialDoctorId, onOpenCase }: DoctorsViewProps) {
  const { user } = useAuth()
  const canManage = user?.role === 'LabOwner' || user?.role === 'LabManager'
  const [toast, notify] = useTimedMessage()
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const [branchToDelete, setBranchToDelete] = useState<DoctorClinicDto | null>(null)
  const [activeTab, setActiveTab] = useState<DoctorTab>('cases')

  const directory = useDoctorsDirectory()
  const [selectedId, setSelectedId] = useState<string | null>(initialDoctorId ?? null)
  useOnValueChange(initialDoctorId, (id) => {
    if (id) setSelectedId(id)
  })
  // The first doctor is selected until the user picks one.
  if (!selectedId && directory.doctors.length > 0) setSelectedId(directory.doctors[0].id)

  const workspace = useDoctorWorkspace(selectedId, activeTab, lang)
  const { detail } = workspace
  const doctorId = selectedId ?? ''
  const billing = useDoctorBilling(doctorId, workspace.cases, lang, notify)
  const profile = useDoctorProfileMutations(lang, notify)
  const branches = useClinicBranches(doctorId, lang, notify)
  const prices = useDoctorPriceDraft(detail, lang, notify)

  const reportFailure = (err: unknown, fallback: string) => notify(err instanceof Error && err.message ? err.message : fallback)

  const openPdf = async (invoiceId: string, kind: 'invoice' | 'receipt') => {
    try {
      await openInvoicePdf(invoiceId, kind, lang)
    } catch (err) {
      reportFailure(err, pickLang(lang, 'ما قدرناش نفتح الملف.', 'The PDF could not be opened.'))
    }
  }

  const download = async (path: string, fileName: string) => {
    try {
      await downloadAuthedFile(path, fileName)
    } catch (err) {
      reportFailure(err, pickLang(lang, 'ما قدرناش نجهّز الملف.', 'Export failed'))
    }
  }

  const exportCases = () => {
    if (!detail) return
    const params = new URLSearchParams({ lang })
    if (workspace.casesBounds.fromIso) params.set('fromDate', workspace.casesBounds.fromIso)
    if (workspace.casesBounds.toIso) params.set('toDate', workspace.casesBounds.toIso)
    void download(`/api/v1/doctors/${detail.id}/cases/export-excel?${params.toString()}`, `${detail.code}_cases.xlsx`)
  }

  const directoryProps = {
    lang,
    financeLocked,
    directory,
    selectedId,
    onSelect: setSelectedId,
    onAdd: () => setDialog('add'),
    onExport: () => void download('/api/v1/doctors/export-excel', 'denttag-doctors.xlsx'),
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

      <DoctorMobileSwitcher {...directoryProps} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <DoctorDirectoryCard {...directoryProps} />

        <Card className="space-y-4 p-5 lg:col-span-8">
          {!detail ? (
            <div className="py-20 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {workspace.isDetailLoading
                ? pickLang(lang, 'جاري تحميل بيانات الدكتور...', 'Loading the doctor...')
                : pickLang(lang, 'اختر دكتوراً لعرض حالاته وفروعه وتصدير Excel أو إصدار وإعادة تحميل الفواتير.', 'Select a doctor to inspect cases, branches, Excel export, or invoices.')}
            </div>
          ) : (
            <>
              <DoctorHeader
                lang={lang}
                doctor={detail}
                canManage={canManage}
                uninvoicedCount={billing.uninvoiced.length}
                selectedCount={billing.selectedIds.length}
                isBilling={billing.consolidated.isPending}
                latestConsolidated={workspace.consolidatedInvoices[0] ?? null}
                onEdit={() => setDialog('edit')}
                onExportCases={exportCases}
                onBill={() => setDialog('bill')}
                onOpenInvoice={(id) => void openPdf(id, 'invoice')}
              />

              <DoctorTabsBar
                lang={lang}
                active={activeTab}
                onChange={setActiveTab}
                counts={{ cases: workspace.cases.length, invoices: workspace.invoices.length, clinics: detail.clinics.length }}
              />

              {activeTab === 'cases' && (
                <DoctorCasesTab
                  lang={lang}
                  financeLocked={financeLocked}
                  cases={workspace.cases}
                  isLoading={workspace.isCasesLoading}
                  period={workspace.casesPeriod}
                  onPeriodChange={workspace.setCasesPeriod}
                  billing={billing}
                  consolidatedInvoices={workspace.consolidatedInvoices}
                  onBill={() => setDialog('bill')}
                  onOpenCase={onOpenCase}
                  onOpenPdf={(id, kind) => void openPdf(id, kind)}
                />
              )}
              {activeTab === 'invoices' && (
                <DoctorInvoicesTab
                  lang={lang}
                  financeLocked={financeLocked}
                  invoices={workspace.invoices}
                  isLoading={workspace.isInvoicesLoading}
                  period={workspace.invoicesPeriod}
                  onPeriodChange={workspace.setInvoicesPeriod}
                  onOpenPdf={(id, kind) => void openPdf(id, kind)}
                />
              )}
              {activeTab === 'clinics' && (
                <DoctorBranchesTab
                  lang={lang}
                  clinics={detail.clinics}
                  isAdding={branches.addBranch.isPending}
                  onAdd={branches.addBranch.mutateAsync}
                  onDelete={setBranchToDelete}
                />
              )}
              {activeTab === 'prices' && (
                <DoctorPricesTab
                  lang={lang}
                  priceList={detail.priceList}
                  draft={prices.draft}
                  onPriceChange={prices.setPrice}
                  isSaving={prices.save.isPending}
                  onSave={() => prices.save.mutate(detail.id)}
                />
              )}
              {activeTab === 'statement' && (
                <DoctorStatementTab lang={lang} financeLocked={financeLocked} statement={workspace.statement} isLoading={workspace.isStatementLoading} />
              )}
            </>
          )}
        </Card>
      </div>

      {dialog === 'add' && (
        <AddDoctorDialog
          lang={lang}
          isSaving={profile.addDoctor.isPending}
          error={profile.addDoctor.error}
          onClose={() => {
            profile.addDoctor.reset()
            setDialog(null)
          }}
          onSave={(input) =>
            profile.addDoctor.mutate(input, {
              onSuccess: (created) => {
                setSelectedId(created.id)
                setDialog(null)
              },
            })
          }
        />
      )}

      {dialog === 'edit' && detail && (
        <EditDoctorDialog
          lang={lang}
          doctor={detail}
          isSaving={profile.updateDoctor.isPending}
          error={profile.updateDoctor.error}
          onClose={() => {
            profile.updateDoctor.reset()
            setDialog(null)
          }}
          onSave={(input) => profile.updateDoctor.mutate({ doctor: detail, input }, { onSuccess: () => setDialog(null) })}
        />
      )}

      <ConfirmDialog
        open={dialog === 'bill'}
        title={pickLang(lang, 'تأكيد إصدار الفاتورة المجمّعة', 'Issue a consolidated invoice?')}
        confirmLabel={pickLang(lang, 'إصدار الفاتورة', 'Issue invoice')}
        cancelLabel={pickLang(lang, 'إلغاء', 'Cancel')}
        busy={billing.consolidated.isPending}
        onCancel={() => setDialog(null)}
        onConfirm={() => billing.consolidated.mutate(billing.billableIds, { onSettled: () => setDialog(null) })}
      >
        <p>
          {pickLang(lang, `فاتورة واحدة لـ ${billing.billableIds.length} حالة`, `One invoice for ${billing.billableIds.length} case(s)`)}
          {detail ? ` — ${detail.fullNameAr}` : ''}
        </p>
        <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(billing.billableTotal, lang)}</p>
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(lang, 'المبلغ هيتضاف على حساب الدكتور، والفاتورة تتلغي بعد كده من شاشة الفواتير بس.', "The amount is added to the doctor's balance; it can only be voided later from the invoices screen.")}
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={branchToDelete !== null}
        destructive
        title={pickLang(lang, 'حذف فرع العيادة؟', 'Delete this clinic branch?')}
        confirmLabel={pickLang(lang, 'حذف الفرع', 'Delete branch')}
        cancelLabel={pickLang(lang, 'إلغاء', 'Cancel')}
        busy={branches.deleteBranch.isPending}
        onCancel={() => setBranchToDelete(null)}
        onConfirm={() => branchToDelete && branches.deleteBranch.mutate(branchToDelete.id, { onSettled: () => setBranchToDelete(null) })}
      >
        <p>
          <strong>{branchToDelete?.name}</strong> — {branchToDelete?.address}
        </p>
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(
            lang,
            'الفرع هيختفي من فروع الدكتور ومش هيظهر في الحالات الجديدة. الحالات اللي اتسجلت عليه هتفضل باسمه.',
            "The branch leaves the doctor's list and new cases. Cases already registered on it keep its name.",
          )}
        </p>
      </ConfirmDialog>
    </div>
  )
}
