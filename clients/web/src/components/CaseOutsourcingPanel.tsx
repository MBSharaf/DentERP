import { Check, Copy, Factory, Plus, WhatsappLogo, X } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { fmtDate, fmtMoney, OUTSOURCING_STATUS_META, pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'
import { appHref } from '../lib/publicRoutes'

interface SupplierOption {
  id: string
  name: string
  phone?: string | null
  balanceDue?: number
}

interface CaseItemSlim {
  id: string
  serviceNameAr: string
  serviceNameEn: string
  toothNumbersCsv: string
  unitCount: number
  shade: string
  category?: string
}

interface CaseStageSlim {
  id: string
  stageNameAr?: string | null
  stageNameEn?: string | null
  sortOrder: number
}

interface OutsourcingSummary {
  id: string
  requestNumber: string
  supplierName: string
  supplierPhone?: string | null
  status: number
  expectedDeliveryDateUtc: string
  estimatedCost: number
  agreedCost: number
  actualCost: number
  paidAmount: number
  remainingAmount: number
  shareToken?: string | null
  items: { id: string; toothNumbersCsv: string; serviceName: string; quantitySent: number; quantityReceived: number }[]
}

const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none'
const inputStyle = {
  backgroundColor: 'var(--bg-surface-2)',
  borderColor: 'var(--border-hairline)',
  color: 'var(--ink-primary)',
}

/** Embedded inside Case Detail drawer: view & create partial/full External Manufacturing requests for this case. */
export function CaseOutsourcingPanel({
  lang,
  caseId,
  items,
  stages,
  canCreate = true,
  onOpenOutsourcingPage,
}: {
  lang: Lang
  caseId: string
  items: CaseItemSlim[]
  stages: CaseStageSlim[]
  canCreate?: boolean
  onOpenOutsourcingPage?: () => void
}) {
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [supplierId, setSupplierId] = useState('')
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(() => items.map((i) => i.id))
  const [teethOverrides, setTeethOverrides] = useState<Record<string, string>>({})
  const [instructions, setInstructions] = useState('')
  const [expectedDate, setExpectedDate] = useState(() => new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10))
  const [estimatedCost, setEstimatedCost] = useState('0')
  const [agreedCost, setAgreedCost] = useState('0')
  const [resumeStageId, setResumeStageId] = useState('')
  const [notes, setNotes] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const listQuery = useQuery({
    queryKey: ['case-outsourcing', caseId],
    queryFn: () => authedJson<OutsourcingSummary[]>(`/api/v1/outsourcing?caseId=${caseId}`),
  })

  const suppliersQuery = useQuery({
    queryKey: ['inventory-suppliers-select'],
    queryFn: () => authedJson<SupplierOption[]>('/api/v1/inventory/suppliers'),
    enabled: creating,
  })

  const createMutation = useMutation({
    mutationFn: () => {
      const chosen = items.filter((it) => selectedItemIds.includes(it.id))
      if (chosen.length === 0) throw new Error(pickLang(lang, 'اختر بنداً واحداً على الأقل.', 'Select at least one item.', 'Sélectionnez au moins un élément.'))
      return authedJson<OutsourcingSummary>('/api/v1/outsourcing', {
        method: 'POST',
        body: JSON.stringify({
          caseId,
          supplierId,
          items: chosen.map((it) => {
            const teethCsv = (teethOverrides[it.id] ?? it.toothNumbersCsv).trim()
            const teethCount = teethCsv.split(/[,;\s]+/).filter(Boolean).length || it.unitCount
            return {
              caseItemId: it.id,
              toothNumbersCsv: teethCsv,
              serviceName: pickLang(lang, it.serviceNameAr, it.serviceNameEn),
              material: it.category || it.serviceNameEn,
              shade: it.shade || 'A2',
              quantitySent: Math.max(1, teethCount),
              unitEstimatedCost: 0,
            }
          }),
          caseAttachmentIds: null,
          caseDesignIds: null,
          technicalInstructions: instructions.trim() || 'Follow attached CAD instructions',
          expectedDeliveryDateUtc: new Date(expectedDate).toISOString(),
          estimatedCost: Number(estimatedCost) || 0,
          agreedCost: Number(agreedCost) || 0,
          notes: notes.trim() || null,
          resumeStageId: resumeStageId || null,
          generateShareLink: true,
          shareExpiryDays: 14,
        }),
      })
    },
    onSuccess: () => {
      setCreating(false)
      setError(null)
      setInstructions('')
      setNotes('')
      void queryClient.invalidateQueries({ queryKey: ['case-outsourcing', caseId] })
      void queryClient.invalidateQueries({ queryKey: ['outsourcing-list'] })
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const orders = listQuery.data ?? []

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-black">
          <Factory weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
          {pickLang(lang, 'التصنيع الخارجي لهذه الحالة', 'External Manufacturing for this Case', 'Sous-traitance pour ce cas')} ({orders.length})
        </div>
        <div className="flex flex-wrap gap-1.5">
          {onOpenOutsourcingPage && (
            <button type="button" onClick={onOpenOutsourcingPage} className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-bold">
              {pickLang(lang, 'كل طلبات التصنيع الخارجي', 'All Outsourcing Orders', 'Toutes les commandes')}
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setSelectedItemIds(items.map((i) => i.id))
                setCreating(true)
              }}
              className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
            >
              <Plus weight="bold" size={13} />
              {pickLang(lang, 'إنشاء طلب تصنيع خارجي', 'Create Outsourcing Request', 'Nouvelle sous-traitance')}
            </button>
          )}
        </div>
      </div>

      {orders.length === 0 ? (
        <p className="rounded-xl border p-4 text-center text-xs" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}>
          {pickLang(lang, 'لم يتم إرسال أي بنود من هذه الحالة لمورد خارجي.', 'No items from this case have been outsourced yet.', 'Aucun élément sous-traité pour ce cas.')}
        </p>
      ) : (
        <div className="space-y-2">
          {orders.map((o) => {
            const st = OUTSOURCING_STATUS_META[o.status] ?? OUTSOURCING_STATUS_META[0]
            const shareUrl = o.shareToken ? `${window.location.origin}${appHref(`/supplier-order/${encodeURIComponent(o.shareToken)}`)}` : ''
            const totalSent = o.items.reduce((s, i) => s + i.quantitySent, 0)
            const totalRec = o.items.reduce((s, i) => s + i.quantityReceived, 0)
            return (
              <div key={o.id} className="space-y-2 rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-num font-black" dir="ltr">{o.requestNumber}</span> · <b>{o.supplierName}</b>
                    <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {pickLang(lang, `مستلم ${totalRec} / ${totalSent} وحدة`, `Received ${totalRec} / ${totalSent} units`, `Reçu ${totalRec} / ${totalSent}`)}
                      {' · '}
                      {pickLang(lang, 'التسليم:', 'Expected:', 'Échéance :')} {fmtDate(o.expectedDeliveryDateUtc, lang)}
                      {' · '}
                      {fmtMoney(o.actualCost || o.agreedCost || o.estimatedCost, lang)}
                    </div>
                  </div>
                  <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{pickLang(lang, st.ar, st.en, st.fr)}</span>
                </div>

                {shareUrl && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(shareUrl)
                        setCopiedId(o.id)
                        setTimeout(() => setCopiedId(null), 1800)
                      }}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                    >
                      {copiedId === o.id ? <Check size={12} /> : <Copy size={12} />}
                      {copiedId === o.id ? pickLang(lang, 'تم النسخ', 'Copied', 'Copié') : pickLang(lang, 'نسخ رابط المورد', 'Copy Supplier Link', 'Copier lien')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const phone = (o.supplierPhone ?? '').replace(/\D+/g, '')
                        const msg = `${o.requestNumber}\n${shareUrl}`
                        window.open(`https://wa.me/${phone.startsWith('0') ? `2${phone}` : phone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer')
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold text-white"
                      style={{ backgroundColor: '#16A34A' }}
                    >
                      <WhatsappLogo weight="fill" size={12} /> WhatsApp
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={() => setCreating(false)}>
          <div className="bento-card max-h-[90vh] w-full max-w-xl space-y-3 overflow-y-auto rounded-2xl p-5" style={{ backgroundColor: 'var(--bg-surface-solid)' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">{pickLang(lang, 'إنشاء طلب تصنيع خارجي', 'Create Outsourcing Request', 'Créer une demande de sous-traitance')}</h3>
              <button type="button" onClick={() => setCreating(false)} className="cursor-pointer"><X size={16} /></button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'المورد / المعمل الخارجي *', 'Supplier / External Lab *', 'Fournisseur *')}</label>
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={inputCls} style={inputStyle}>
                <option value="">{pickLang(lang, '-- اختر المورد --', '-- Select Supplier --', '-- Choisir --')}</option>
                {(suppliersQuery.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name} {s.phone ? `(${s.phone})` : ''}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold">{pickLang(lang, 'اختر البنود والأسنان المطلوب إرسالها:', 'Select Teeth / Items to Outsource:', 'Sélectionner dents / éléments :')}</label>
              {items.map((it) => {
                const checked = selectedItemIds.includes(it.id)
                return (
                  <div key={it.id} className="space-y-1 rounded-xl border p-2.5 text-xs" style={{ borderColor: checked ? 'var(--brand-teal-solid)' : 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <label className="flex cursor-pointer items-center gap-2 font-bold">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => setSelectedItemIds((prev) => e.target.checked ? [...prev, it.id] : prev.filter((x) => x !== it.id))}
                      />
                      <span>{pickLang(lang, it.serviceNameAr, it.serviceNameEn)} ({it.shade})</span>
                    </label>
                    {checked && (
                      <input
                        dir="ltr"
                        value={teethOverrides[it.id] ?? it.toothNumbersCsv}
                        onChange={(e) => setTeethOverrides((prev) => ({ ...prev, [it.id]: e.target.value }))}
                        placeholder="e.g. 11, 12"
                        className={inputCls}
                        style={{ ...inputStyle, backgroundColor: 'var(--bg-surface-1)' }}
                      />
                    )}
                  </div>
                )
              })}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'تاريخ التسليم المتوقع', 'Expected Delivery', 'Livraison prévue')}</label>
                <input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'التكلفة التقديرية', 'Estimated Cost', 'Coût estimé')}</label>
                <input type="number" min="0" value={estimatedCost} onChange={(e) => setEstimatedCost(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'التكلفة المتفق عليها', 'Agreed Cost', 'Coût convenu')}</label>
                <input type="number" min="0" value={agreedCost} onChange={(e) => setAgreedCost(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'المرحلة الداخلية التي يعود إليها الشغل بعد QC', 'Resume Internal Stage after QC', 'Étape de reprise après CQ')}</label>
              <select value={resumeStageId} onChange={(e) => setResumeStageId(e.target.value)} className={inputCls} style={inputStyle}>
                <option value="">{pickLang(lang, 'تلقائي (المرحلة التالية)', 'Auto (Next Stage)', 'Automatique')}</option>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>{s.sortOrder}. {pickLang(lang, s.stageNameAr ?? '', s.stageNameEn ?? '')}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'التعليمات الفنية للمورد', 'Technical Instructions for Supplier', 'Instructions techniques')}</label>
              <textarea rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} className={inputCls} style={inputStyle} />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'ملاحظات داخلية', 'Internal Notes', 'Notes internes')}</label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} style={inputStyle} />
            </div>

            {error && <p className="text-xs font-bold" style={{ color: 'var(--accent-coral-ink)' }}>{error}</p>}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreating(false)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                disabled={!supplierId || selectedItemIds.length === 0 || createMutation.isPending}
                onClick={() => createMutation.mutate()}
                className="btn-coral cursor-pointer rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50"
              >
                {pickLang(lang, 'إنشاء الطلب وتوليد رابط المورد', 'Create & Generate Supplier Link', 'Créer la demande')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
