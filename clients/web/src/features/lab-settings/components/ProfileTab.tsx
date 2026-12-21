import { pickLang } from '../../../api/enums'
import { FloppyDisk } from '../../../components/icons'
import { Card } from '../../../components/ui/Card'
import { Field } from '../../../components/ui/Field'
import { useRowKeys } from '../../../hooks/useRowKeys'
import type { Lang } from '../../../i18n/translations'
import type { useLabProfile } from '../hooks/useLabProfile'
import type { InvoiceDisplayOptions, LabProfileDto } from '../types'
import { BrandAssetCard } from './BrandAssetCard'
import { CustomFieldsEditor, PaymentInstructionsEditor } from './InvoiceRowsEditors'
import { InvoicePreview } from './InvoicePreview'

const CONTROL = 'ui-control w-full'
const CONTROL_STYLE = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }

type TextKey = 'nameAr' | 'nameEn' | 'address' | 'phonePrimary' | 'commercialRegister' | 'invoicePrefix'

interface ProfileTabProps {
  lang: Lang
  profile: ReturnType<typeof useLabProfile>
}

/** Lab identity and invoice branding, edited beside a live preview of the printed invoice. */
export function ProfileTab({ lang, profile }: ProfileTabProps) {
  const { draft } = profile
  // Editable rows without ids keep their React key when another row is removed.
  const paymentKeys = useRowKeys(draft?.paymentInstructions.length ?? 0)
  const fieldKeys = useRowKeys(draft?.customInvoiceFields.length ?? 0)

  if (!draft) {
    return (
      <Card className="p-8 text-center text-xs" role="status" style={{ color: 'var(--ink-muted)' }}>
        {pickLang(lang, 'جاري تحميل ملف المعمل...', 'Loading the lab profile...')}
      </Card>
    )
  }

  const set = (patch: Partial<LabProfileDto>) => profile.setDraft({ ...draft, ...patch })
  const textFields: { key: TextKey; label: string; ltr?: boolean; mono?: boolean }[] = [
    { key: 'nameAr', label: pickLang(lang, 'اسم المعمل (عربي)', 'Lab Name (AR)') },
    { key: 'nameEn', label: pickLang(lang, 'اسم المعمل (إنجليزي)', 'Lab Name (EN)'), ltr: true },
    { key: 'address', label: pickLang(lang, 'العنوان بالتفصيل', 'Address') },
    { key: 'phonePrimary', label: pickLang(lang, 'الهاتف الرئيسي', 'Primary Phone'), ltr: true },
    { key: 'commercialRegister', label: pickLang(lang, 'السجل التجاري', 'Commercial Register'), ltr: true },
    { key: 'invoicePrefix', label: pickLang(lang, 'بادئة رقم الفاتورة', 'Invoice Prefix'), ltr: true, mono: true },
  ]
  const displayToggles: [keyof InvoiceDisplayOptions, string][] = [
    ['showPatientName', pickLang(lang, 'إظهار اسم المريض', 'Show Patient')],
    ['showTeethFdi', pickLang(lang, 'إظهار أرقام FDI', 'Show FDI Teeth')],
    ['showShade', pickLang(lang, 'إظهار اللون Shade', 'Show Shade')],
    ['showStamp', pickLang(lang, 'إظهار ختم المعمل', 'Show Stamp')],
    ['showPaymentInstructions', pickLang(lang, 'إظهار طرق الدفع', 'Show Payment Info')],
    ['showQrCode', pickLang(lang, 'إظهار QR', 'Show QR')],
  ]
  const assetBusy = profile.uploadAsset.isPending || profile.deleteAsset.isPending

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <Card className="space-y-4 p-5 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <div>
            <h2 className="font-display text-base font-bold">{pickLang(lang, 'تخصيص بيانات المعمل المطبوعة على الفاتورة', 'Customize Lab Branding & Invoice Details')}</h2>
            <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'أضف أو عدّل أو امسح أي حقل وشاهد التحديث لحظياً في الفاتورة.', 'Add, edit, or delete any printed field with live invoice preview.')}
            </p>
          </div>
          <button
            type="button"
            disabled={profile.save.isPending}
            onClick={() => profile.save.mutate(draft)}
            className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60"
          >
            <FloppyDisk size={16} />
            {pickLang(lang, 'حفظ التغييرات', 'Save Profile')}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(['logo', 'stamp'] as const).map((kind) => (
            <BrandAssetCard
              key={kind}
              lang={lang}
              kind={kind}
              imageUrl={kind === 'logo' ? profile.logoUrl : profile.stampUrl}
              hasImage={kind === 'logo' ? draft.hasLogo : draft.hasStamp}
              isBusy={assetBusy}
              onUpload={(file) => profile.uploadAsset.mutate({ kind, file })}
              onDelete={() => profile.deleteAsset.mutate(kind)}
            />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {textFields.map((f) => (
            <Field key={f.key} label={f.label}>
              <input
                dir={f.ltr ? 'ltr' : undefined}
                value={draft[f.key] ?? ''}
                onChange={(e) => set({ [f.key]: f.key === 'invoicePrefix' ? e.target.value.toUpperCase() : e.target.value })}
                className={`${f.mono ? 'font-mono-code ' : ''}${CONTROL}`}
                style={CONTROL_STYLE}
              />
            </Field>
          ))}
        </div>

        <PaymentInstructionsEditor lang={lang} rows={draft.paymentInstructions} rowKeys={paymentKeys} onChange={(paymentInstructions) => set({ paymentInstructions })} />
        <CustomFieldsEditor lang={lang} rows={draft.customInvoiceFields} rowKeys={fieldKeys} onChange={(customInvoiceFields) => set({ customInvoiceFields })} />

        <Field label={pickLang(lang, 'تذييل الفاتورة / الضمان (عربي)', 'Invoice Footer / Warranty')}>
          <input value={draft.invoiceFooterAr ?? ''} onChange={(e) => set({ invoiceFooterAr: e.target.value })} className={CONTROL} style={CONTROL_STYLE} />
        </Field>

        <fieldset className="flex flex-wrap gap-3 text-xs">
          <legend className="sr-only">{pickLang(lang, 'اللي يظهر في الفاتورة', 'Shown on the invoice')}</legend>
          {displayToggles.map(([key, label]) => (
            <label key={key} className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={draft.displayOptions[key]}
                onChange={(e) => set({ displayOptions: { ...draft.displayOptions, [key]: e.target.checked } })}
                className="accent-[#3A7578]"
              />
              {label}
            </label>
          ))}
        </fieldset>
      </Card>

      <InvoicePreview lang={lang} profile={draft} logoUrl={profile.logoUrl} stampUrl={profile.stampUrl} paymentKeyAt={paymentKeys.keyAt} />
    </div>
  )
}
