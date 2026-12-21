import { useId, useState } from 'react'
import { fmtMoney, pickLang } from '../../../api/enums'
import { Check, PencilSimple, Trash, X } from '../../../components/icons'
import { Card } from '../../../components/ui/Card'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import type { Lang } from '../../../i18n/translations'
import type { NewServiceInput, useLabCatalog } from '../hooks/useLabCatalog'
import { ALL_STAGES_CSV, CATEGORY_PRESETS, toggleCsv } from '../staffRules'
import type { LabServiceDto } from '../types'
import { StageChips } from './StageChips'

const CONTROL = 'ui-control w-full'
const CONTROL_STYLE = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }
const MAX_DAYS = 30
/** Hidden types stay listed, dimmed. */
const HIDDEN_OPACITY = 0.6
const EMPTY_SERVICE: NewServiceInput = { category: 'زيركون', name: '', price: '', days: '3', stagesCsv: ALL_STAGES_CSV }

function AddServiceForm({ lang, catalog }: { lang: Lang; catalog: ReturnType<typeof useLabCatalog> }) {
  const [form, setForm] = useState(EMPTY_SERVICE)
  const set = (patch: Partial<NewServiceInput>) => setForm((prev) => ({ ...prev, ...patch }))
  const listId = useId()
  const labels = {
    category: pickLang(lang, 'الفئة (زيركون...)', 'Category'),
    name: pickLang(lang, 'اسم التركيبة * (مثال: تاج زيركون مالتي لاير)', 'Restoration Name *'),
    price: pickLang(lang, 'السعر (ج.م) *', 'Price (EGP) *'),
    days: pickLang(lang, 'أيام التنفيذ', 'Days'),
  }

  return (
    <Card className="space-y-3 p-4">
      <div>
        <h3 className="font-display text-sm font-bold">{pickLang(lang, 'إضافة نوع تركيبة جديد خاص بمعملك', 'Add Custom Lab Restoration Type')}</h3>
        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(
            lang,
            'كل معمل يتحكم بالكامل في أنواع التركيبات التي يشتغل عليها وأسعارها — وتظهر فوراً في شاشة تسجيل حالة جديدة.',
            'Each lab controls its own restoration catalog — changes immediately appear in New Case.',
          )}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="sm:col-span-2">
          <input list={listId} value={form.category} onChange={(e) => set({ category: e.target.value })} placeholder={labels.category} aria-label={labels.category} className={CONTROL} style={CONTROL_STYLE} />
          <datalist id={listId}>
            {CATEGORY_PRESETS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={labels.name} aria-label={labels.name} className={`sm:col-span-4 ${CONTROL}`} style={CONTROL_STYLE} />
        <input type="number" min={0} value={form.price} onChange={(e) => set({ price: e.target.value })} placeholder={labels.price} aria-label={labels.price} className={`font-num sm:col-span-2 ${CONTROL}`} style={CONTROL_STYLE} />
        <input type="number" min={1} max={MAX_DAYS} value={form.days} onChange={(e) => set({ days: e.target.value })} placeholder={labels.days} aria-label={labels.days} className={`font-num sm:col-span-2 ${CONTROL}`} style={CONTROL_STYLE} />
        <button
          type="button"
          disabled={!form.name.trim() || !(Number(form.price) > 0) || catalog.add.isPending}
          onClick={() => catalog.add.mutate(form, { onSuccess: () => setForm((prev) => ({ ...prev, name: '', price: '' })) })}
          className="btn-coral cursor-pointer rounded-xl py-2 text-xs font-bold disabled:opacity-50 sm:col-span-2"
        >
          {pickLang(lang, '+ إضافة تركيبة', '+ Add Type')}
        </button>
      </div>
      <StageChips lang={lang} label={pickLang(lang, 'المراحل الافتراضية:', 'Default Stages:')} valueCsv={form.stagesCsv} onToggle={(code) => set({ stagesCsv: toggleCsv(form.stagesCsv, code) })} />
    </Card>
  )
}

interface ServiceRowProps {
  lang: Lang
  service: LabServiceDto
  editing: LabServiceDto | null
  isSaving: boolean
  onEdit: (svc: LabServiceDto | null) => void
  onSave: (svc: LabServiceDto) => void
  onDelete: (svc: LabServiceDto) => void
}

function ServiceRow({ lang, service: s, editing, isSaving, onEdit, onSave, onDelete }: ServiceRowProps) {
  const statusLabel = s.isActive ? pickLang(lang, 'نشط', 'Active') : pickLang(lang, 'مخفي', 'Hidden')
  if (editing?.id !== s.id) {
    return (
      <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', opacity: s.isActive ? 1 : HIDDEN_OPACITY }}>
        <td className="px-4 py-2.5 font-semibold">{s.category}</td>
        <td className="px-4 py-2.5 font-bold">{s.nameAr}</td>
        <td className="font-num px-4 py-2.5 text-end font-bold">{fmtMoney(s.defaultPrice, lang)}</td>
        <td className="font-num px-4 py-2.5 text-end">{s.estimatedDays}d</td>
        <td className="px-4 py-2.5 text-center">
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: s.isActive ? 'var(--semantic-success-bg)' : 'var(--bg-surface-subtle)', color: s.isActive ? 'var(--semantic-success)' : 'var(--ink-muted)' }}
          >
            {statusLabel}
          </span>
        </td>
        <td className="px-4 py-2.5 text-end">
          <div className="inline-flex items-center gap-1.5">
            <button type="button" onClick={() => onEdit(s)} aria-label={pickLang(lang, `تعديل ${s.nameAr}`, `Edit ${s.nameAr}`)} className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg">
              <PencilSimple size={14} style={{ color: 'var(--brand-teal-ink)' }} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(s)}
              aria-label={pickLang(lang, `حذف ${s.nameAr}`, `Delete ${s.nameAr}`)}
              className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
              style={{ color: 'var(--accent-coral-ink)' }}
            >
              <Trash size={14} />
            </button>
          </div>
        </td>
      </tr>
    )
  }

  const e = editing
  return (
    <tr className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
      <td className="px-4 py-2.5">
        <input value={e.category} onChange={(ev) => onEdit({ ...e, category: ev.target.value })} aria-label={pickLang(lang, 'الفئة', 'Category')} className={CONTROL} style={CONTROL_STYLE} />
      </td>
      <td className="px-4 py-2.5">
        <input value={e.nameAr} onChange={(ev) => onEdit({ ...e, nameAr: ev.target.value })} aria-label={pickLang(lang, 'اسم التركيبة', 'Restoration name')} className={CONTROL} style={CONTROL_STYLE} />
      </td>
      <td className="px-4 py-2.5 text-end">
        <input type="number" min={0} value={e.defaultPrice} onChange={(ev) => onEdit({ ...e, defaultPrice: Number(ev.target.value) || 0 })} aria-label={pickLang(lang, 'السعر', 'Price')} className={`font-num w-28 ${CONTROL}`} style={CONTROL_STYLE} />
      </td>
      <td className="px-4 py-2.5 text-end">
        <input type="number" min={1} value={e.estimatedDays} onChange={(ev) => onEdit({ ...e, estimatedDays: Number(ev.target.value) || 1 })} aria-label={pickLang(lang, 'أيام التنفيذ', 'Days')} className={`font-num w-16 ${CONTROL}`} style={CONTROL_STYLE} />
      </td>
      <td className="px-4 py-2.5 text-center">
        <label className="inline-flex cursor-pointer items-center gap-1 text-[11px]">
          <input type="checkbox" checked={e.isActive} onChange={(ev) => onEdit({ ...e, isActive: ev.target.checked })} className="accent-[#3A7578]" />
          {pickLang(lang, 'نشط', 'Active')}
        </label>
      </td>
      <td className="px-4 py-2.5 text-end">
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            disabled={isSaving || !e.nameAr.trim()}
            onClick={() => onSave(e)}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold text-white disabled:opacity-60"
            style={{ backgroundColor: 'var(--brand-teal-solid)' }}
          >
            <Check size={12} /> {pickLang(lang, 'حفظ', 'Save')}
          </button>
          <button type="button" aria-label={pickLang(lang, 'إلغاء التعديل', 'Cancel editing')} onClick={() => onEdit(null)} className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg">
            <X size={12} />
          </button>
        </div>
      </td>
    </tr>
  )
}

/** The lab's restoration types: add new ones, edit prices and days, hide or remove them. */
export function CatalogTab({ lang, catalog }: { lang: Lang; catalog: ReturnType<typeof useLabCatalog> }) {
  const [editing, setEditing] = useState<LabServiceDto | null>(null)
  const [toDelete, setToDelete] = useState<LabServiceDto | null>(null)

  return (
    <div className="space-y-4">
      <AddServiceForm lang={lang} catalog={catalog} />

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-2.5 text-start">{pickLang(lang, 'الفئة', 'Category')}</th>
                <th className="px-4 py-2.5 text-start">{pickLang(lang, 'اسم التركيبة', 'Restoration Type')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'السعر الافتراضي', 'Default Rate')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'أيام التنفيذ', 'Days')}</th>
                <th className="px-4 py-2.5 text-center">{pickLang(lang, 'الحالة', 'Status')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'تعديل / حذف', 'Edit / Delete')}</th>
              </tr>
            </thead>
            <tbody>
              {catalog.isLoading && (
                <tr>
                  <td colSpan={6} role="status" className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                    {pickLang(lang, 'جاري تحميل أنواع التركيبات...', 'Loading restoration types...')}
                  </td>
                </tr>
              )}
              {!catalog.isLoading && catalog.services.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                    {pickLang(lang, 'لسه مفيش أنواع تركيبات. ضيف أول نوع من الفورم اللي فوق.', 'No restoration types yet. Add the first one above.')}
                  </td>
                </tr>
              )}
              {catalog.services.map((s) => (
                <ServiceRow
                  key={s.id}
                  lang={lang}
                  service={s}
                  editing={editing}
                  isSaving={catalog.update.isPending}
                  onEdit={setEditing}
                  onSave={(svc) => catalog.update.mutate(svc, { onSuccess: () => setEditing(null) })}
                  onDelete={setToDelete}
                />
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <ConfirmDialog
        open={toDelete !== null}
        destructive
        title={pickLang(lang, `حذف «${toDelete?.nameAr ?? ''}»؟`, `Remove "${toDelete?.nameAr ?? ''}"?`)}
        confirmLabel={pickLang(lang, 'حذف', 'Remove')}
        cancelLabel={pickLang(lang, 'إلغاء', 'Cancel')}
        busy={catalog.remove.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && catalog.remove.mutate(toDelete.id, { onSettled: () => setToDelete(null) })}
      >
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(
            lang,
            'لو النوع ده متسجل على حالات قبل كده، هيتخفي بس عشان الحالات القديمة تفضل سليمة. لو مش مستخدم، هيتمسح نهائي.',
            'If cases already use this type it is only hidden, so old cases stay intact. If no case uses it, it is deleted for good.',
          )}
        </p>
      </ConfirmDialog>
    </div>
  )
}
