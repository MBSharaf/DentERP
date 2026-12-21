import { pickLang } from '../../../api/enums'
import { Plus, Trash } from '../../../components/icons'
import type { Lang } from '../../../i18n/translations'
import type { CustomInvoiceField, PaymentInstruction } from '../types'

const ROW_INPUT = 'ui-control w-full'
const ROW_STYLE = { backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }
const PANEL_STYLE = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }

interface RowKeys {
  keyAt: (index: number) => string | number
  removeAt: (index: number) => void
}

function replaceAt<T>(list: T[], index: number, next: T): T[] {
  return list.map((item, i) => (i === index ? next : item))
}

interface PaymentEditorProps {
  lang: Lang
  rows: PaymentInstruction[]
  rowKeys: RowKeys
  onChange: (rows: PaymentInstruction[]) => void
}

/** Payment methods printed on the invoice (InstaPay, bank, wallets). */
export function PaymentInstructionsEditor({ lang, rows, rowKeys, onChange }: PaymentEditorProps) {
  return (
    <fieldset className="space-y-2 rounded-2xl border p-3.5" style={PANEL_STYLE}>
      <div className="flex items-center justify-between">
        <legend className="text-xs font-bold">{pickLang(lang, 'طرق الدفع المطبوعة (InstaPay / بنك / فودافون كاش)', 'Printed Payment Instructions')}</legend>
        <button
          type="button"
          onClick={() => onChange([...rows, { method: 'InstaPay', details: '' }])}
          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
        >
          <Plus size={12} /> {pickLang(lang, 'إضافة', 'Add')}
        </button>
      </div>
      {rows.map((row, i) => (
        <div key={rowKeys.keyAt(i)} className="flex items-center gap-2">
          <input
            value={row.method}
            onChange={(e) => onChange(replaceAt(rows, i, { ...row, method: e.target.value }))}
            placeholder={pickLang(lang, 'الطريقة', 'Method')}
            aria-label={pickLang(lang, `طريقة الدفع ${i + 1}`, `Payment method ${i + 1}`)}
            className={`w-36 ${ROW_INPUT}`}
            style={ROW_STYLE}
          />
          <input
            value={row.details}
            onChange={(e) => onChange(replaceAt(rows, i, { ...row, details: e.target.value }))}
            placeholder={pickLang(lang, 'التفاصيل / الحساب', 'Details / IBAN / Handle')}
            aria-label={pickLang(lang, `تفاصيل طريقة الدفع ${i + 1}`, `Payment details ${i + 1}`)}
            className={ROW_INPUT}
            style={ROW_STYLE}
          />
          <button
            type="button"
            aria-label={pickLang(lang, `حذف طريقة الدفع ${i + 1}`, `Remove payment method ${i + 1}`)}
            onClick={() => {
              rowKeys.removeAt(i)
              onChange(rows.filter((_, idx) => idx !== i))
            }}
            className="btn-surface flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg"
            style={{ color: 'var(--accent-coral-ink)' }}
          >
            <Trash size={13} />
          </button>
        </div>
      ))}
    </fieldset>
  )
}

interface FieldsEditorProps {
  lang: Lang
  rows: CustomInvoiceField[]
  rowKeys: RowKeys
  onChange: (rows: CustomInvoiceField[]) => void
}

/** Extra labelled lines in the invoice header, such as a licence number. */
export function CustomFieldsEditor({ lang, rows, rowKeys, onChange }: FieldsEditorProps) {
  return (
    <fieldset className="space-y-2 rounded-2xl border p-3.5" style={PANEL_STYLE}>
      <div className="flex items-center justify-between">
        <legend className="text-xs font-bold">{pickLang(lang, 'حقول إضافية مخصصة على الفاتورة', 'Custom Invoice Header Fields')}</legend>
        <button
          type="button"
          onClick={() => onChange([...rows, { key: `f${Date.now()}`, labelAr: 'حقل جديد', labelEn: 'Custom Field', value: '' }])}
          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
        >
          <Plus size={12} /> {pickLang(lang, 'إضافة حقل', 'Add Field')}
        </button>
      </div>
      {rows.map((row, i) => (
        <div key={rowKeys.keyAt(i)} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <input
            value={row.labelAr}
            onChange={(e) => onChange(replaceAt(rows, i, { ...row, labelAr: e.target.value }))}
            placeholder="التسمية عربي"
            aria-label={pickLang(lang, `اسم الحقل بالعربي ${i + 1}`, `Arabic label ${i + 1}`)}
            className={`sm:col-span-4 ${ROW_INPUT}`}
            style={ROW_STYLE}
          />
          <input
            value={row.labelEn}
            onChange={(e) => onChange(replaceAt(rows, i, { ...row, labelEn: e.target.value }))}
            placeholder="English Label"
            aria-label={pickLang(lang, `اسم الحقل بالإنجليزي ${i + 1}`, `English label ${i + 1}`)}
            className={`sm:col-span-3 ${ROW_INPUT}`}
            style={ROW_STYLE}
          />
          <input
            value={row.value}
            onChange={(e) => onChange(replaceAt(rows, i, { ...row, value: e.target.value }))}
            placeholder={pickLang(lang, 'القيمة', 'Value')}
            aria-label={pickLang(lang, `قيمة الحقل ${i + 1}`, `Field value ${i + 1}`)}
            className={`sm:col-span-4 ${ROW_INPUT}`}
            style={ROW_STYLE}
          />
          <button
            type="button"
            aria-label={pickLang(lang, `حذف الحقل ${i + 1}`, `Remove field ${i + 1}`)}
            onClick={() => {
              rowKeys.removeAt(i)
              onChange(rows.filter((_, idx) => idx !== i))
            }}
            className="btn-surface flex h-8 w-full cursor-pointer items-center justify-center rounded-lg sm:col-span-1"
            style={{ color: 'var(--accent-coral-ink)' }}
          >
            <Trash size={13} />
          </button>
        </div>
      ))}
    </fieldset>
  )
}
