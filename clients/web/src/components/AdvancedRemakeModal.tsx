import { ArrowCounterClockwise, X } from '@phosphor-icons/react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { pickLang, REMAKE_FAULT_LABELS } from '../api/enums'
import type { Lang } from '../i18n/translations'

interface RemakeReasonOption {
  id: string
  code: string
  nameAr: string
  nameEn: string
  nameFr: string
}

interface CaseItemInputRow {
  id: string
  serviceNameAr: string
  serviceNameEn: string
  toothNumbersCsv: string
  unitCount: number
  shade: string
  category?: string
}

interface DepartmentOption {
  id: string
  nameAr: string
  nameEn: string
}

interface TechOption {
  id: string
  fullName: string
}

interface SupplierOption {
  id: string
  name: string
}

const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }

export function AdvancedRemakeModal({
  lang,
  caseId,
  caseNumber,
  items,
  technicians,
  onClose,
  onSuccess,
}: {
  lang: Lang
  caseId: string
  caseNumber: string
  items: CaseItemInputRow[]
  technicians: TechOption[]
  onClose: () => void
  onSuccess: (createdCaseNumber: string) => void
}) {
  const [scope, setScope] = useState<number>(1) // 0=FullCase, 1=PartialItems
  const [selectedTeeth, setSelectedTeeth] = useState<Record<string, string[]>>({})
  const [materialOverrides, setMaterialOverrides] = useState<Record<string, string>>({})
  const [shadeOverrides, setShadeOverrides] = useState<Record<string, string>>({})
  const [reasonId, setReasonId] = useState('')
  const [customReason, setCustomReason] = useState('')
  const [faultParty, setFaultParty] = useState('1') // LabFault
  const [paymentType, setPaymentType] = useState('0') // 0 Free, 1 Paid, 2 PartiallyPaid
  const [remakeCost, setRemakeCost] = useState('0')
  const [chargeAmount, setChargeAmount] = useState('0')
  const [deptId, setDeptId] = useState('')
  const [respTechId, setRespTechId] = useState('')
  const [reassignTechId, setReassignTechId] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  const reasonsQuery = useQuery({
    queryKey: ['remake-reasons'],
    queryFn: () => authedJson<RemakeReasonOption[]>('/api/v1/remakes/reasons'),
  })

  const deptsQuery = useQuery({
    queryKey: ['departments-select'],
    queryFn: () => authedJson<DepartmentOption[]>('/api/v1/departments'),
  })

  const suppliersQuery = useQuery({
    queryKey: ['inventory-suppliers-select'],
    queryFn: () => authedJson<SupplierOption[]>('/api/v1/inventory/suppliers'),
  })

  const toggleTooth = (itemId: string, tooth: string) => {
    setSelectedTeeth((prev) => {
      const cur = prev[itemId] ?? []
      const next = cur.includes(tooth) ? cur.filter((t) => t !== tooth) : [...cur, tooth]
      return { ...prev, [itemId]: next }
    })
  }

  const submitMutation = useMutation({
    mutationFn: () => {
      const chosenReasonObj = (reasonsQuery.data ?? []).find((r) => r.id === reasonId)
      const finalReason = customReason.trim() || (chosenReasonObj ? pickLang(lang, chosenReasonObj.nameAr, chosenReasonObj.nameEn, chosenReasonObj.nameFr) : '')
      if (!finalReason) throw new Error(pickLang(lang, 'اختر أو اكتب سبب إعادة التصنيع.', 'Select or enter remake reason.', 'Sélectionnez un motif.'))

      const partialItems = scope === 1
        ? Object.entries(selectedTeeth)
            .filter(([, teeth]) => teeth.length > 0)
            .map(([caseItemId, teeth]) => ({
              caseItemId,
              selectedToothNumbersCsv: teeth.join(', '),
              materialOverride: materialOverrides[caseItemId]?.trim() || null,
              shadeOverride: shadeOverrides[caseItemId]?.trim() || null,
            }))
        : null

      if (scope === 1 && (!partialItems || partialItems.length === 0)) {
        throw new Error(pickLang(lang, 'اختر سناً واحداً على الأقل لإعادة التصنيع الجزئي.', 'Select at least one tooth for Partial Case Remake.', 'Sélectionnez au moins une dent.'))
      }

      return authedJson<{ caseNumber: string }>(`/api/v1/cases/${caseId}/advanced-remake`, {
        method: 'POST',
        body: JSON.stringify({
          scope,
          selectedItems: partialItems,
          reasonId: reasonId || null,
          reason: finalReason,
          faultParty: Number(faultParty),
          paymentType: Number(paymentType),
          remakeCost: Number(remakeCost) || 0,
          chargeToDoctorAmount: Number(paymentType) === 0 ? 0 : Number(chargeAmount) || null,
          assignedDepartmentId: deptId || null,
          responsibleTechnicianId: respTechId || null,
          reassignToTechnicianId: reassignTechId || null,
          supplierId: supplierId || null,
          dueDateUtc: new Date(dueDate).toISOString(),
          notes: notes.trim() || null,
        }),
      })
    },
    onSuccess: (created) => onSuccess(created.caseNumber),
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={onClose}>
      <div className="bento-card max-h-[92vh] w-full max-w-2xl space-y-3.5 overflow-y-auto rounded-2xl p-5" style={{ backgroundColor: 'var(--bg-surface-solid)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowCounterClockwise weight="duotone" size={20} style={{ color: 'var(--accent-coral)' }} />
            <h3 className="text-base font-black">
              {pickLang(lang, `إعادة تصنيع (Remake) — ${caseNumber}`, `Create Remake — ${caseNumber}`, `Créer une reprise — ${caseNumber}`)}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer"><X size={18} /></button>
        </div>

        {/* Scope Selector: Full Case vs Partial Item-Level */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setScope(1)}
            className={`cursor-pointer rounded-xl border p-3 text-start text-xs font-bold ${scope === 1 ? 'btn-coral' : 'btn-surface'}`}
          >
            <div>🦷 {pickLang(lang, 'إعادة تصنيع جزئي (سن / بند محدد)', 'Partial Case Remake (Specific Teeth)', 'Reprise partielle (dents)')}</div>
            <div className="mt-0.5 text-[10px] opacity-85">{pickLang(lang, 'إعادة تصنيع أسنان محددة دون التأثير على باقي الحالة', 'Remake only selected teeth/items', 'Refaire uniquement certaines dents')}</div>
          </button>
          <button
            type="button"
            onClick={() => setScope(0)}
            className={`cursor-pointer rounded-xl border p-3 text-start text-xs font-bold ${scope === 0 ? 'btn-coral' : 'btn-surface'}`}
          >
            <div>📦 {pickLang(lang, 'إعادة تصنيع الحالة بالكامل', 'Full Case Remake', 'Reprise complète du cas')}</div>
            <div className="mt-0.5 text-[10px] opacity-85">{pickLang(lang, 'نسخ جميع البنود والأسنان في طلب Remake جديد', 'Remake all items in the case', 'Refaire tous les éléments')}</div>
          </button>
        </div>

        {/* Partial Item Tooth Picker */}
        {scope === 1 && (
          <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
            <div className="text-xs font-black">{pickLang(lang, 'اختر الأسنان المطلوب إعادة تصنيعها:', 'Select Teeth to Remake:', 'Sélectionnez les dents à refaire :')}</div>
            {items.map((it) => {
              const teeth = it.toothNumbersCsv.split(/[,;\s]+/).map((t) => t.trim()).filter(Boolean)
              const picked = selectedTeeth[it.id] ?? []
              return (
                <div key={it.id} className="space-y-2 rounded-xl border p-2.5 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-1)' }}>
                  <div className="font-bold">{pickLang(lang, it.serviceNameAr, it.serviceNameEn)} ({it.shade})</div>
                  <div className="flex flex-wrap gap-1.5">
                    {teeth.map((t) => {
                      const on = picked.includes(t)
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => toggleTooth(it.id, t)}
                          className="font-num cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-black transition"
                          style={{
                            borderColor: on ? 'var(--accent-coral)' : 'var(--border-hairline)',
                            backgroundColor: on ? 'var(--accent-coral)' : 'var(--bg-surface-2)',
                            color: on ? '#fff' : 'var(--ink-primary)',
                          }}
                        >
                          #{t}
                        </button>
                      )
                    })}
                  </div>
                  {picked.length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={materialOverrides[it.id] ?? ''}
                        onChange={(e) => setMaterialOverrides((prev) => ({ ...prev, [it.id]: e.target.value }))}
                        placeholder={pickLang(lang, 'تغيير الخامة (اختياري)', 'Material override (optional)', 'Matériau (optionnel)')}
                        className={inputCls}
                        style={inputStyle}
                      />
                      <input
                        value={shadeOverrides[it.id] ?? ''}
                        onChange={(e) => setShadeOverrides((prev) => ({ ...prev, [it.id]: e.target.value }))}
                        placeholder={pickLang(lang, `تغيير اللون (الحالي ${it.shade})`, `Shade override (${it.shade})`, `Teinte (${it.shade})`)}
                        className={inputCls}
                        style={inputStyle}
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Reason & Fault */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'سبب إعادة التصنيع *', 'Remake Reason *', 'Motif de reprise *')}</label>
            <select value={reasonId} onChange={(e) => setReasonId(e.target.value)} className={inputCls} style={inputStyle}>
              <option value="">{pickLang(lang, '-- اختر السبب --', '-- Select Reason --', '-- Choisir --')}</option>
              {(reasonsQuery.data ?? []).map((r) => (
                <option key={r.id} value={r.id}>{pickLang(lang, r.nameAr, r.nameEn, r.nameFr)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'المسؤولية (Fault Party)', 'Responsible Party', 'Responsabilité')}</label>
            <select value={faultParty} onChange={(e) => setFaultParty(e.target.value)} className={inputCls} style={inputStyle}>
              {Object.entries(REMAKE_FAULT_LABELS)
                .filter(([k]) => k !== '0')
                .map(([k, v]) => (
                  <option key={k} value={k}>{pickLang(lang, v.ar, v.en, v.fr)}</option>
                ))}
            </select>
          </div>
        </div>

        <input
          value={customReason}
          onChange={(e) => setCustomReason(e.target.value)}
          placeholder={pickLang(lang, 'تفاصيل إضافية لسبب إعادة التصنيع...', 'Additional reason details...', 'Détails supplémentaires...')}
          className={inputCls}
          style={inputStyle}
        />

        {/* Pricing Mode */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'نوع التكلفة', 'Payment Type', 'Facturation')}</label>
            <select value={paymentType} onChange={(e) => setPaymentType(e.target.value)} className={inputCls} style={inputStyle}>
              <option value="0">{pickLang(lang, 'مجاني (Free Remake)', 'Free Remake', 'Reprise gratuite')}</option>
              <option value="1">{pickLang(lang, 'مدفوع (Paid Remake)', 'Paid Remake', 'Reprise payante')}</option>
              <option value="2">{pickLang(lang, 'مدفوع جزئياً (Partially Paid)', 'Partially Paid Remake', 'Partiellement payante')}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'تكلفة التصنيع الداخلية', 'Internal Remake Cost', 'Coût interne')}</label>
            <input type="number" min="0" value={remakeCost} onChange={(e) => setRemakeCost(e.target.value)} className={inputCls} style={inputStyle} />
          </div>
          {paymentType !== '0' && (
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'المبلغ المحسوب على الطبيب', 'Charge to Doctor', 'Montant facturé')}</label>
              <input type="number" min="0" value={chargeAmount} onChange={(e) => setChargeAmount(e.target.value)} className={inputCls} style={inputStyle} />
            </div>
          )}
        </div>

        {/* Assignment */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'القسم المسؤول', 'Assigned Department', 'Département')}</label>
            <select value={deptId} onChange={(e) => setDeptId(e.target.value)} className={inputCls} style={inputStyle}>
              <option value="">{pickLang(lang, 'افتراضي حسب المسار', 'Default by workflow', 'Par défaut')}</option>
              {(deptsQuery.data ?? []).map((d) => <option key={d.id} value={d.id}>{pickLang(lang, d.nameAr, d.nameEn)}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الفني المنفذ الجديد', 'Assign Technician', 'Technicien assigné')}</label>
            <select value={reassignTechId} onChange={(e) => setReassignTechId(e.target.value)} className={inputCls} style={inputStyle}>
              <option value="">{pickLang(lang, '-- اختياري --', '-- Optional --', '-- Optionnel --')}</option>
              {technicians.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الفني المسؤول عن الخطأ (لتقارير الجودة)', 'Responsible Tech (Quality Log)', 'Technicien responsable')}</label>
            <select value={respTechId} onChange={(e) => setRespTechId(e.target.value)} className={inputCls} style={inputStyle}>
              <option value="">{pickLang(lang, 'تلقائي من الحالة الأصلية', 'Auto from original case', 'Automatique')}</option>
              {technicians.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'موعد التسليم المتوقع', 'Expected Completion', 'Date prévue')}</label>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputCls} style={inputStyle} />
          </div>
        </div>

        {faultParty === '3' && (
          <div>
            <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'المورد المسؤول', 'Responsible Supplier', 'Fournisseur responsable')}</label>
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={inputCls} style={inputStyle}>
              <option value="">--</option>
              {(suppliersQuery.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}

        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={pickLang(lang, 'ملاحظات إضافية...', 'Notes...', 'Notes...')} className={inputCls} style={inputStyle} />

        {error && <p className="text-xs font-bold" style={{ color: 'var(--accent-coral-ink)' }}>{error}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
            {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </button>
          <button type="button" disabled={submitMutation.isPending} onClick={() => submitMutation.mutate()} className="btn-coral cursor-pointer rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50">
            {pickLang(lang, 'إنشاء طلب Remake', 'Create Remake', 'Créer la reprise')}
          </button>
        </div>
      </div>
    </div>
  )
}
