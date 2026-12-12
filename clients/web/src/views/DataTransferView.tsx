import {
  Archive,
  CheckCircle,
  DownloadSimple,
  FileCsv,
  FileXls,
  ShieldCheck,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedFetch, authedJson, downloadAuthedFile, IS_DEMO_PREVIEW } from '../api/client'
import { pickLang } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

interface BackgroundJobDto {
  id: string
  kind: string
  title: string
  status: number // 0 Queued, 1 Running, 2 Completed, 3 Failed
  progressPercent: number
  resultFileName?: string | null
  summary?: string | null
  errorMessage?: string | null
}

interface CsvPreviewResponse {
  headers: string[]
  totalRows: number
  sampleRows: Record<string, string>[]
  suggestedMapping: Record<string, string>
}

interface DoctorImportRowValidation {
  rowNumber: number
  doctorName: string
  phone: string
  email?: string | null
  clinicName?: string | null
  status: string // Valid | Duplicate | Error
  duplicateReason?: string | null
  errors: string[]
}

interface DoctorImportValidationSummary {
  totalRows: number
  validNewCount: number
  duplicateCount: number
  errorCount: number
  rows: DoctorImportRowValidation[]
}

interface DoctorImportResultDto {
  totalProcessed: number
  importedCount: number
  updatedCount: number
  skippedCount: number
  failedCount: number
  errors: { rowNumber: number; doctorName: string; phone: string; error: string }[]
  errorCsvBase64: string
}

const MAPPING_FIELDS: { key: string; ar: string; en: string; fr: string; required?: boolean }[] = [
  { key: 'doctorName', ar: 'اسم الطبيب', en: 'Doctor Name', fr: 'Nom du dentiste', required: true },
  { key: 'phone', ar: 'رقم الهاتف', en: 'Phone', fr: 'Téléphone', required: true },
  { key: 'email', ar: 'البريد الإلكتروني', en: 'Email', fr: 'E-mail' },
  { key: 'clinicName', ar: 'اسم العيادة', en: 'Clinic Name', fr: 'Nom de la clinique' },
  { key: 'branch', ar: 'الفرع / المدينة', en: 'Branch / City', fr: 'Succursale / Ville' },
  { key: 'address', ar: 'العنوان', en: 'Address', fr: 'Adresse' },
  { key: 'specialization', ar: 'التخصص', en: 'Specialization', fr: 'Spécialité' },
  { key: 'defaultPricing', ar: 'التسعير الافتراضي / الخصم %', en: 'Default Pricing / Discount %', fr: 'Tarif / Remise %' },
  { key: 'notes', ar: 'ملاحظات', en: 'Notes', fr: 'Remarques' },
  { key: 'status', ar: 'الحالة (Active / Archived)', en: 'Status', fr: 'Statut' },
]

const EXPORT_ENTITIES: { key: string; ar: string; en: string; fr: string }[] = [
  { key: 'Doctors', ar: 'الأطباء', en: 'Doctors', fr: 'Dentistes' },
  { key: 'Cases', ar: 'الحالات', en: 'Cases', fr: 'Cas' },
  { key: 'Employees', ar: 'الموظفون والفنيون', en: 'Employees', fr: 'Employés' },
  { key: 'Suppliers', ar: 'الموردون', en: 'Suppliers', fr: 'Fournisseurs' },
  { key: 'Inventory', ar: 'المخزون والخامات', en: 'Inventory', fr: 'Inventaire' },
  { key: 'Invoices', ar: 'الفواتير', en: 'Invoices', fr: 'Factures' },
  { key: 'Payments', ar: 'المدفوعات', en: 'Payments', fr: 'Paiements' },
  { key: 'Remakes', ar: 'إعادة التصنيع (Remakes)', en: 'Remakes', fr: 'Reprises' },
  { key: 'ProductionHistory', ar: 'سجل مراحل الإنتاج', en: 'Production History', fr: 'Historique production' },
  { key: 'Departments', ar: 'الأقسام', en: 'Departments', fr: 'Départements' },
  { key: 'Services', ar: 'الخدمات', en: 'Services', fr: 'Services' },
  { key: 'Workflows', ar: 'مسارات الإنتاج', en: 'Workflows', fr: 'Flux de travail' },
]

const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }

export function DataTransferView({
  lang,
  canImport,
  isLabOwner,
}: {
  lang: Lang
  canImport: boolean
  isLabOwner: boolean
}) {
  const [tab, setTab] = useState<'import' | 'export' | 'backup'>(canImport ? 'import' : 'export')

  // 9-Step Doctor CSV Import Wizard state
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<CsvPreviewResponse | null>(null)
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [validation, setValidation] = useState<DoctorImportValidationSummary | null>(null)
  const [duplicateMode, setDuplicateMode] = useState<number>(0) // 0 Skip, 1 UpdateExisting, 2 ImportAsNew
  const [importResult, setImportResult] = useState<DoctorImportResultDto | null>(null)
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Data Export Center state
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [exportStatus, setExportStatus] = useState('')
  const [exportBusy, setExportBusy] = useState<string | null>(null)
  const [activeJob, setActiveJob] = useState<BackgroundJobDto | null>(null)

  const downloadSampleCsv = () => {
    const sample =
      '\uFEFFDoctor Name,Phone,Email,Clinic Name,Branch,Address,Specialization,Default Pricing,Notes,Status\n' +
      'د. أحمد منصور,01012345678,ahmed@clinic.eg,عيادة الابتسامة,المعادي,شارع 9 المعادي,Prosthodontics,5,VIP Clinic,Active\n' +
      'Dr. Claire Moreau,+33611223344,claire@cabinet.fr,Cabinet Moreau,Paris,10 Rue Victor Hugo,Implantologie,0,Client FR,Active\n'
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'denttag-doctors-sample-utf8.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }

  const handleUploadPreview = async (file: File) => {
    setBusy(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await authedFetch('/api/v1/data-transfer/doctors/preview', { method: 'POST', body: fd })
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(b?.detail ?? 'Preview failed')
      }
      const data = (await res.json()) as CsvPreviewResponse
      setCsvFile(file)
      setPreview(data)
      setMapping(data.suggestedMapping)
      setValidation(null)
      setImportResult(null)
      setStep(2)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  const handleValidate = async () => {
    if (!csvFile) return
    setBusy(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('file', csvFile)
      fd.append('mappingJson', JSON.stringify(mapping))
      const res = await authedFetch('/api/v1/data-transfer/doctors/validate', { method: 'POST', body: fd })
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(b?.detail ?? 'Validation failed')
      }
      setValidation((await res.json()) as DoctorImportValidationSummary)
      setStep(3)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  const handleExecuteImport = async () => {
    if (!csvFile) return
    setBusy(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('file', csvFile)
      fd.append('mappingJson', JSON.stringify(mapping))
      fd.append('duplicateMode', String(duplicateMode))
      const res = await authedFetch('/api/v1/data-transfer/doctors/import', { method: 'POST', body: fd })
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(b?.detail ?? 'Import failed')
      }
      setImportResult((await res.json()) as DoctorImportResultDto)
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      setStep(4)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  const downloadErrorReport = () => {
    if (!importResult?.errorCsvBase64) return
    const bin = atob(importResult.errorCsvBase64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const blob = new Blob([bytes], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'doctor-import-errors.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }

  const pollAndDownloadJob = async (initialJob: BackgroundJobDto, fallbackFileName: string) => {
    setActiveJob(initialJob)
    let current = initialJob
    for (let i = 0; i < 90 && (current.status === 0 || current.status === 1); i++) {
      await new Promise((r) => window.setTimeout(r, 450))
      current = await authedJson<BackgroundJobDto>(`/api/v1/jobs/${initialJob.id}`)
      setActiveJob(current)
    }
    if (current.status === 3) {
      throw new Error(current.errorMessage ?? 'Background export failed')
    }
    if (current.status === 2) {
      await downloadAuthedFile(`/api/v1/jobs/${current.id}/download`, current.resultFileName ?? fallbackFileName)
    }
  }

  const runExport = async (entity: string, format: 'csv' | 'xlsx' | 'json') => {
    setExportBusy(`${entity}-${format}`)
    setError(null)
    try {
      const fromIso = fromDate ? new Date(`${fromDate}T00:00:00`).toISOString() : null
      const toIso = toDate ? new Date(`${toDate}T23:59:59.999`).toISOString() : null
      const statusVal = exportStatus.trim() || null

      if (!IS_DEMO_PREVIEW) {
        const queued = await authedJson<BackgroundJobDto>('/api/v1/data-transfer/export/jobs', {
          method: 'POST',
          body: JSON.stringify({ entity, format, fromDate: fromIso, toDate: toIso, status: statusVal }),
        })
        await pollAndDownloadJob(queued, `denttag-${entity.toLowerCase()}.${format}`)
      } else {
        const qs = new URLSearchParams({ entity, format })
        if (fromIso) qs.set('fromDate', fromIso)
        if (toIso) qs.set('toDate', toIso)
        if (statusVal) qs.set('status', statusVal)
        await downloadAuthedFile(`/api/v1/data-transfer/export?${qs.toString()}`, `denttag-${entity.toLowerCase()}.${format}`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setExportBusy(null)
    }
  }

  const runFullBackup = async () => {
    setExportBusy('full-zip')
    setError(null)
    try {
      if (!IS_DEMO_PREVIEW) {
        const queued = await authedJson<BackgroundJobDto>('/api/v1/data-transfer/full-tenant-zip/jobs', {
          method: 'POST',
        })
        await pollAndDownloadJob(queued, 'denttag-full-tenant-backup.zip')
      } else {
        await downloadAuthedFile('/api/v1/data-transfer/full-tenant-zip', 'denttag-full-tenant-backup.zip')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Backup failed')
    } finally {
      setExportBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {canImport && (
          <button type="button" onClick={() => setTab('import')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${tab === 'import' ? 'btn-coral' : 'btn-surface'}`}>
            <UploadSimple size={15} /> {pickLang(lang, 'استيراد الأطباء (CSV UTF-8)', 'Doctor CSV Import', 'Import Dentistes CSV')}
          </button>
        )}
        <button type="button" onClick={() => setTab('export')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${tab === 'export' ? 'btn-coral' : 'btn-surface'}`}>
          <DownloadSimple size={15} /> {pickLang(lang, 'مركز تصدير البيانات (12 وحدة)', 'Data Export Center', 'Centre d’export')}
        </button>
        {isLabOwner && (
          <button type="button" onClick={() => setTab('backup')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${tab === 'backup' ? 'btn-coral' : 'btn-surface'}`}>
            <Archive size={15} /> {pickLang(lang, 'النسخة الكاملة للمعمل (ZIP)', 'Full Tenant Export (ZIP)', 'Export Complet (ZIP)')}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl px-4 py-2.5 text-xs font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
          <WarningCircle size={15} className="inline" /> {error}
        </div>
      )}

      {/* TAB 1: DOCTOR CSV IMPORT WIZARD */}
      {tab === 'import' && canImport && (
        <SpotlightCard interactive={false} className="space-y-4 p-5">
          {/* Step Indicator */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            {[
              { n: 1, ar: '1. رفع CSV', en: '1. Upload CSV', fr: '1. Fichier CSV' },
              { n: 2, ar: '2. المعاينة وربط الأعمدة', en: '2. Preview & Map Columns', fr: '2. Aperçu & Mapping' },
              { n: 3, ar: '3. التحقق والتكرارات', en: '3. Validate & Duplicates', fr: '3. Validation & Doublons' },
              { n: 4, ar: '4. النتائج والأخطاء', en: '4. Results & Errors', fr: '4. Résultats' },
            ].map((s) => (
              <span key={s.n} className="rounded-xl px-3 py-1" style={{ backgroundColor: step >= s.n ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)', color: step >= s.n ? '#fff' : 'var(--ink-muted)' }}>
                {pickLang(lang, s.ar, s.en, s.fr)}
              </span>
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-3 rounded-2xl border-2 border-dashed p-8 text-center" style={{ borderColor: 'var(--border-strong)' }}>
              <FileCsv weight="duotone" size={44} className="mx-auto" style={{ color: 'var(--brand-teal-ink)' }} />
              <p className="text-sm font-black">{pickLang(lang, 'ارفع ملف CSV بترميز UTF-8 لبيانات الأطباء (يدعم العربية والإنجليزية والفرنسية)', 'Upload UTF-8 CSV file of Doctors (Arabic / English / French supported)', 'Téléversez un fichier CSV UTF-8 des dentistes')}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <label className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold">
                  <UploadSimple weight="bold" size={15} /> {busy ? pickLang(lang, 'جاري القراءة...', 'Reading...', 'Lecture...') : pickLang(lang, 'اختر ملف CSV', 'Choose CSV File', 'Choisir CSV')}
                  <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleUploadPreview(f) }} />
                </label>
                <button type="button" onClick={downloadSampleCsv} className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold">
                  <DownloadSimple size={15} /> {pickLang(lang, 'تنزيل نموذج CSV', 'Download Sample CSV', 'Modèle CSV')}
                </button>
              </div>
            </div>
          )}

          {step === 2 && preview && (
            <div className="space-y-4">
              <div className="text-xs font-bold">{pickLang(lang, `تم قراءة ${preview.totalRows} صف بنجاح. طابق أعمدة الملف بحقول DentERP:`, `Loaded ${preview.totalRows} row(s). Map CSV columns to Doctor fields:`, `${preview.totalRows} ligne(s) chargée(s). Associez les colonnes :`)}</div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {MAPPING_FIELDS.map((f) => (
                  <div key={f.key}>
                    <label className="mb-1 block text-[11px] font-bold">
                      {pickLang(lang, f.ar, f.en, f.fr)} {f.required ? '*' : ''}
                    </label>
                    <select
                      value={mapping[f.key] ?? ''}
                      onChange={(e) => setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className={inputCls}
                      style={inputStyle}
                    >
                      <option value="">-- {pickLang(lang, 'تجاهل', 'Ignore', 'Ignorer')} --</option>
                      {preview.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                ))}
              </div>

              {/* Sample Preview Table */}
              <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                <table className="w-full text-start text-[11px]">
                  <thead>
                    <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                      {preview.headers.map((h) => <th key={h} className="p-2 text-start font-bold">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.sampleRows.slice(0, 5).map((row, idx) => (
                      <tr key={idx} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                        {preview.headers.map((h) => <td key={h} className="p-2">{row[h]}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between">
                <button type="button" onClick={() => setStep(1)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">{pickLang(lang, 'رجوع', 'Back', 'Retour')}</button>
                <button type="button" disabled={!mapping.doctorName || !mapping.phone || busy} onClick={() => void handleValidate()} className="btn-coral cursor-pointer rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50">
                  {busy ? '...' : pickLang(lang, 'التحقق وفحص التكرارات', 'Validate & Detect Duplicates', 'Valider et détecter doublons')}
                </button>
              </div>
            </div>
          )}

          {step === 3 && validation && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border p-3 text-center" style={{ borderColor: 'var(--border-hairline)' }}><div className="font-num text-xl font-black">{validation.totalRows}</div><div className="text-[11px]">{pickLang(lang, 'الإجمالي', 'Total', 'Total')}</div></div>
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}><div className="font-num text-xl font-black">{validation.validNewCount}</div><div className="text-[11px] font-bold">{pickLang(lang, 'جديد وصالح', 'Valid New', 'Nouveaux valides')}</div></div>
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}><div className="font-num text-xl font-black">{validation.duplicateCount}</div><div className="text-[11px] font-bold">{pickLang(lang, 'مكرر', 'Duplicate', 'Doublons')}</div></div>
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}><div className="font-num text-xl font-black">{validation.errorCount}</div><div className="text-[11px] font-bold">{pickLang(lang, 'أخطاء', 'Errors', 'Erreurs')}</div></div>
              </div>

              {validation.duplicateCount > 0 && (
                <div className="space-y-1.5 rounded-xl border p-3.5 text-xs" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <div className="font-black">{pickLang(lang, 'طريقة التعامل مع الأطباء المكررين (لا يتم الدمج التلقائي أبداً):', 'Duplicate Handling Policy (No silent auto-merge):', 'Gestion des doublons :')}</div>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold"><input type="radio" checked={duplicateMode === 0} onChange={() => setDuplicateMode(0)} /> {pickLang(lang, 'تخطي المكرر (Skip)', 'Skip', 'Ignorer')}</label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold"><input type="radio" checked={duplicateMode === 1} onChange={() => setDuplicateMode(1)} /> {pickLang(lang, 'تحديث السجل الحالي (Update Existing)', 'Update Existing', 'Mettre à jour')}</label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold"><input type="radio" checked={duplicateMode === 2} onChange={() => setDuplicateMode(2)} /> {pickLang(lang, 'استيراد كطبيب جديد (Import as New)', 'Import as New', 'Importer comme nouveau')}</label>
                  </div>
                </div>
              )}

              <div className="max-h-60 overflow-auto rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                <table className="w-full text-start text-[11px]">
                  <thead>
                    <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                      <th className="p-2">#</th><th className="p-2">{pickLang(lang, 'الاسم', 'Name', 'Nom')}</th><th className="p-2">{pickLang(lang, 'الهاتف', 'Phone', 'Tél.')}</th><th className="p-2">{pickLang(lang, 'الحالة', 'Status', 'Statut')}</th><th className="p-2">{pickLang(lang, 'التفاصيل', 'Details', 'Détails')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {validation.rows.slice(0, 50).map((r) => (
                      <tr key={r.rowNumber} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                        <td className="font-num p-2">{r.rowNumber}</td>
                        <td className="p-2 font-bold">{r.doctorName}</td>
                        <td className="p-2" dir="ltr">{r.phone}</td>
                        <td className="p-2 font-bold">{r.status}</td>
                        <td className="p-2">{r.duplicateReason || r.errors.join(' · ') || '✓'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between">
                <button type="button" onClick={() => setStep(2)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">{pickLang(lang, 'تعديل الأعمدة', 'Edit Mapping', 'Modifier mapping')}</button>
                <button type="button" disabled={busy} onClick={() => void handleExecuteImport()} className="btn-coral cursor-pointer rounded-xl px-6 py-2 text-xs font-bold">
                  {busy ? '...' : pickLang(lang, 'تأكيد وتنفيذ الاستيراد', 'Confirm & Execute Import', 'Confirmer et importer')}
                </button>
              </div>
            </div>
          )}

          {step === 4 && importResult && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-black" style={{ color: 'var(--semantic-success)' }}>
                <CheckCircle weight="fill" size={22} /> {pickLang(lang, 'اكتملت عملية استيراد الأطباء!', 'Doctor CSV Import Completed!', 'Import terminé !')}
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}><div className="font-num text-xl font-black">{importResult.importedCount}</div><div className="text-[11px] font-bold">{pickLang(lang, 'تم استيراده', 'Imported', 'Importés')}</div></div>
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}><div className="font-num text-xl font-black">{importResult.updatedCount}</div><div className="text-[11px] font-bold">{pickLang(lang, 'تم تحديثه', 'Updated', 'Mis à jour')}</div></div>
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'var(--bg-surface-2)' }}><div className="font-num text-xl font-black">{importResult.skippedCount}</div><div className="text-[11px] font-bold">{pickLang(lang, 'تم تخطيه', 'Skipped', 'Ignorés')}</div></div>
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}><div className="font-num text-xl font-black">{importResult.failedCount}</div><div className="text-[11px] font-bold">{pickLang(lang, 'فشل', 'Failed', 'Échoués')}</div></div>
              </div>
              <div className="flex flex-wrap gap-2">
                {importResult.failedCount > 0 && (
                  <button type="button" onClick={downloadErrorReport} className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold">
                    <DownloadSimple size={15} /> {pickLang(lang, 'تنزيل ملف أخطاء الاستيراد (CSV)', 'Download Error Report CSV', 'Télécharger rapport d’erreurs')}
                  </button>
                )}
                <button type="button" onClick={() => { setStep(1); setCsvFile(null); setPreview(null); setValidation(null); setImportResult(null) }} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                  {pickLang(lang, 'استيراد ملف آخر', 'Import Another File', 'Nouvel import')}
                </button>
              </div>
            </div>
          )}
        </SpotlightCard>
      )}

      {/* Live Background Job Queue Progress Banner */}
      {activeJob && (
        <SpotlightCard interactive={false} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-black">
              {pickLang(lang, 'طابور المهام الخلفية (Background Job):', 'Background Job Queue:', 'File d’attente arrière-plan :')}{' '}
              {activeJob.title}
            </span>
            <span className="font-num font-bold" style={{ color: activeJob.status === 3 ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)' }}>
              {activeJob.status === 0
                ? pickLang(lang, 'في الانتظار...', 'Queued...', 'En file...')
                : activeJob.status === 1
                  ? pickLang(lang, `جاري التجهيز (${activeJob.progressPercent}%)`, `Processing (${activeJob.progressPercent}%)`, `En cours (${activeJob.progressPercent}%)`)
                  : activeJob.status === 2
                    ? pickLang(lang, `اكتمل ✓ ${activeJob.summary ?? ''}`, `Completed ✓ ${activeJob.summary ?? ''}`, `Terminé ✓ ${activeJob.summary ?? ''}`)
                    : pickLang(lang, 'فشل', 'Failed', 'Échec')}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(8, activeJob.progressPercent)}%`,
                backgroundColor: activeJob.status === 3 ? 'var(--accent-coral)' : 'var(--brand-teal)',
              }}
            />
          </div>
        </SpotlightCard>
      )}

      {/* TAB 2: DATA EXPORT CENTER (ALL 12 ENTITIES) */}
      {tab === 'export' && (
        <div className="space-y-4">
          <SpotlightCard interactive={false} className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'من تاريخ (اختياري)', 'From Date', 'Du')}</label>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} style={inputStyle} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'إلى تاريخ (اختياري)', 'To Date', 'Au')}</label>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} style={inputStyle} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'فلتر الحالة (اختياري)', 'Status Filter', 'Statut')}</label>
              <input value={exportStatus} onChange={(e) => setExportStatus(e.target.value)} placeholder="Active, Delivered, Paid, LowStock..." className={inputCls} style={inputStyle} />
            </div>
          </SpotlightCard>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {EXPORT_ENTITIES.map((ent) => (
              <SpotlightCard key={ent.key} interactive={false} className="space-y-3 p-4">
                <div className="text-sm font-black">{pickLang(lang, ent.ar, ent.en, ent.fr)}</div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={exportBusy === `${ent.key}-csv`}
                    onClick={() => void runExport(ent.key, 'csv')}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                  >
                    <FileCsv size={14} /> CSV
                  </button>
                  <button
                    type="button"
                    disabled={exportBusy === `${ent.key}-xlsx`}
                    onClick={() => void runExport(ent.key, 'xlsx')}
                    className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                  >
                    <FileXls size={14} /> Excel
                  </button>
                  <button
                    type="button"
                    disabled={exportBusy === `${ent.key}-json`}
                    onClick={() => void runExport(ent.key, 'json')}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                  >
                    JSON
                  </button>
                </div>
              </SpotlightCard>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: FULL TENANT DATA BACKUP ZIP */}
      {tab === 'backup' && isLabOwner && (
        <SpotlightCard interactive={false} className="space-y-4 p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck weight="duotone" size={34} style={{ color: 'var(--brand-teal-ink)' }} />
            <div className="space-y-1">
              <h3 className="text-base font-black">{pickLang(lang, 'تصدير نسخة كاملة ومنظمة لبيانات المعمل (Full Tenant ZIP)', 'Full Laboratory Data Export (Structured ZIP)', 'Export Complet des Données du Laboratoire (ZIP)')}</h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                {pickLang(
                  lang,
                  'تحتوي النسخة على ملف manifest.json ومجلد data/ بجميع الجداول (الأطباء، الحالات، الحسابات، المخازن، الموردين، الأقسام، الموظفين، المسارات، سجل الإنتاج، التصميمات) بصيغ JSON وCSV مع الحفاظ على العلاقات، بالإضافة لمجلد attachments/ بكافة الملفات والصور والتصميمات.',
                  'Contains manifest.json, data/ (JSON & CSV for Doctors, Cases, Accounting, Inventory, Suppliers, Departments, Employees, Workflows, Production History, Designs preserving relational IDs), and attachments/ with all stored scans, designs, and branding files.',
                  'Contient manifest.json, data/ (JSON & CSV avec relations) et attachments/ (scans, conceptions, fichiers).',
                )}
              </p>
              <p className="text-xs font-bold" style={{ color: 'var(--semantic-success)' }}>
                🔒 {pickLang(lang, 'أمان 100%: لا يتم تصدير أي كلمات مرور أو PIN أو مفاتيح API أو روابط سرية، ومحصورة تماماً ببيانات معملك فقط.', '100% Secure: Zero passwords, PIN hashes, API keys, or secret tokens exported; strictly isolated to your laboratory.', '100% Sécurisé : aucun mot de passe, clé API ou jeton secret inclus ; isolé à votre laboratoire.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={exportBusy === 'full-zip'}
            onClick={() => void runFullBackup()}
            className="btn-coral inline-flex cursor-pointer items-center gap-2 rounded-xl px-6 py-3 text-xs font-black disabled:opacity-50"
          >
            <Archive weight="bold" size={16} />
            {exportBusy === 'full-zip'
              ? pickLang(lang, 'جاري تجهيز ملف الـ ZIP...', 'Building Full Backup ZIP...', 'Création du ZIP...')
              : pickLang(lang, 'تنزيل النسخة الكاملة للمعمل (ZIP)', 'Download Full Laboratory Backup (.zip)', 'Télécharger la sauvegarde complète (.zip)')}
          </button>
        </SpotlightCard>
      )}
    </div>
  )
}
