import { useState } from 'react'
import { pickLang } from '../../../api/enums'
import { MapPin, Plus, Trash } from '../../../components/icons'
import type { Lang } from '../../../i18n/translations'
import { DEFAULT_GOVERNORATE, type NewBranchInput } from '../hooks/useDoctorMutations'
import type { DoctorClinicDto } from '../types'

const EMPTY_BRANCH: NewBranchInput = { name: '', phone: '', governorate: DEFAULT_GOVERNORATE, city: '', address: '' }
const CONTROL_STYLE = { backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }

interface DoctorBranchesTabProps {
  lang: Lang
  clinics: DoctorClinicDto[]
  isAdding: boolean
  /** Resolves once the branch is saved, so the form is only cleared on success. */
  onAdd: (input: NewBranchInput) => Promise<unknown>
  onDelete: (clinic: DoctorClinicDto) => void
}

/** The doctor's clinic branches: add one, or remove any but the last. */
export function DoctorBranchesTab({ lang, clinics, isAdding, onAdd, onDelete }: DoctorBranchesTabProps) {
  const [form, setForm] = useState(EMPTY_BRANCH)
  const set = (patch: Partial<NewBranchInput>) => setForm((prev) => ({ ...prev, ...patch }))

  const handleAdd = async () => {
    try {
      await onAdd(form)
      setForm(EMPTY_BRANCH)
    } catch {
      // The error is shown by the caller; the typed branch stays in the form.
    }
  }

  const fields: { key: keyof NewBranchInput; label: string; ltr?: boolean }[] = [
    { key: 'name', label: pickLang(lang, 'اسم الفرع * (مثال: فرع التجمع الخامس)', 'Branch Name *') },
    { key: 'phone', label: pickLang(lang, 'هاتف الفرع (اختياري)', 'Branch Phone (optional)'), ltr: true },
    { key: 'governorate', label: pickLang(lang, 'المحافظة', 'Governorate') },
    { key: 'city', label: pickLang(lang, 'المنطقة / المدينة', 'Area / City') },
  ]
  const addressLabel = pickLang(lang, 'عنوان الفرع بالتفصيل', 'Full Branch Address')

  return (
    <div className="space-y-4">
      <div className="space-y-2.5 rounded-2xl border p-4" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
        <p className="text-xs font-bold">{pickLang(lang, '+ إضافة فرع عيادة جديد للدكتور', '+ Add New Clinic Branch')}</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {fields.map((f) => (
            <input
              key={f.key}
              dir={f.ltr ? 'ltr' : undefined}
              value={form[f.key]}
              onChange={(e) => set({ [f.key]: e.target.value })}
              placeholder={f.label}
              aria-label={f.label}
              className="ui-control w-full"
              style={CONTROL_STYLE}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={form.address} onChange={(e) => set({ address: e.target.value })} placeholder={addressLabel} aria-label={addressLabel} className="ui-control w-full flex-1" style={CONTROL_STYLE} />
          <button
            type="button"
            disabled={!form.name.trim() || isAdding}
            onClick={() => void handleAdd()}
            className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
          >
            <Plus size={14} />
            {pickLang(lang, 'حفظ الفرع', 'Add Branch')}
          </button>
        </div>
      </div>

      <ul className="space-y-2">
        {clinics.map((cl) => (
          <li key={cl.id} className="flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-start gap-3">
              <MapPin size={18} style={{ color: 'var(--brand-teal-ink)' }} className="mt-0.5 shrink-0" />
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold">{cl.name}</p>
                  {cl.isDefault && (
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                      {pickLang(lang, 'الفرع الرئيسي', 'Primary')}
                    </span>
                  )}
                </div>
                <p style={{ color: 'var(--ink-muted)' }}>
                  {cl.governorate} · {cl.city} — {cl.address}
                  {cl.phone ? ` · ${cl.phone}` : ''}
                </p>
              </div>
            </div>
            {clinics.length > 1 && (
              <button
                type="button"
                onClick={() => onDelete(cl)}
                className="btn-surface flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg"
                style={{ color: 'var(--accent-coral-ink)' }}
                title={pickLang(lang, 'حذف الفرع', 'Delete branch')}
                aria-label={pickLang(lang, `حذف فرع ${cl.name}`, `Delete branch ${cl.name}`)}
              >
                <Trash size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
