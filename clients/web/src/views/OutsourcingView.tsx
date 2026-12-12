import {
  Check,
  CheckCircle,
  Copy,
  CurrencyCircleDollar,
  DownloadSimple,
  Factory,
  Package,
  ShieldCheck,
  Trash,
  UploadSimple,
  WhatsappLogo,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedFetch, authedJson, authedPagedList, downloadAuthedFile } from '../api/client'
import { fmtDate, fmtMoney, OUTSOURCING_STATUS_META, PAYMENT_METHOD_LABELS, pickLang } from '../api/enums'
import { PaginationBar } from '../components/PaginationBar'
import { ListRowsSkeleton } from '../components/Skeleton'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'
import { appHref } from '../lib/publicRoutes'

interface OutsourcingOrder {
  id: string
  requestNumber: string
  caseId: string
  caseNumber: string
  supplierId: string
  supplierName: string
  supplierPhone?: string | null
  technicalInstructions: string
  notes?: string | null
  expectedDeliveryDateUtc: string
  isOverdue: boolean
  estimatedCost: number
  agreedCost: number
  actualCost: number
  supplierInvoiceNumber?: string | null
  paidAmount: number
  remainingAmount: number
  paymentStatus: number
  status: number
  accountingPosted: boolean
  shareToken?: string | null
  shareExpiresAtUtc?: string | null
  shareRevoked: boolean
  createdByName: string
  createdAtUtc: string
  items: { id: string; toothNumbersCsv: string; serviceName: string; material: string; shade: string; quantitySent: number; quantityReceived: number; quantityRemaining: number; quantityApproved: number; quantityRejected: number }[]
  files: { id: string; fileKind: string; fileName: string; sizeBytes: number; uploadedByName: string; createdAtUtc: string }[]
  receipts: { id: string; receivedAtUtc: string; receivedByName: string; totalQuantityReceived: number; actualCost: number; notes?: string | null }[]
  inspections: { id: string; result: number; rejectionAction: number; inspectorName: string; notes?: string | null; inspectedAtUtc: string }[]
  history: { id: string; fromStatus: number; toStatus: number; actorName: string; notes?: string | null; createdAtUtc: string }[]
  payments: { id: string; receiptNumber: string; amount: number; method: number; referenceNumber?: string | null; paidByName: string; paymentDateUtc: string }[]
}

const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }

export function OutsourcingView({ lang, canPay }: { lang: Lang; canPay: boolean }) {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [page, setPage] = useState(1)
  const OUTSOURCING_PAGE_SIZE = 20
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [modalMode, setModalMode] = useState<'none' | 'receive' | 'qc' | 'pay'>('none')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // Partial Receive form state
  const [recQty, setRecQty] = useState<Record<string, string>>({})
  const [recCost, setRecCost] = useState('0')
  const [recInvNo, setRecInvNo] = useState('')
  const [recNotes, setRecNotes] = useState('')
  const [recPhoto, setRecPhoto] = useState<File | null>(null)

  // QC Inspection form state
  const [qcResult, setQcResult] = useState('0') // 0 Approved, 1 Rejected, 2 Rework
  const [qcRejectAction, setQcRejectAction] = useState('1') // 1 ReturnToSupplier, 2 RemakeInHouse
  const [qcNotes, setQcNotes] = useState('')
  const [qcPhoto, setQcPhoto] = useState<File | null>(null)

  // Supplier Payment form state
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState('0')
  const [payRef, setPayRef] = useState('')
  const [payNotes, setPayNotes] = useState('')

  useEffect(() => {
    setPage(1)
  }, [statusFilter])

  const listQuery = useQuery({
    queryKey: ['outsourcing-list', page, statusFilter],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), pageSize: String(OUTSOURCING_PAGE_SIZE) })
      if (statusFilter) qs.set('status', statusFilter)
      return authedPagedList<OutsourcingOrder[]>(`/api/v1/outsourcing?${qs.toString()}`)
    },
    placeholderData: (prev) => prev,
  })

  const orders = listQuery.data?.items ?? []
  const totalOrders = listQuery.data?.totalCount ?? orders.length
  const selected = orders.find((o) => o.id === selectedId) ?? orders[0] ?? null

  const refreshAll = (msg?: string) => {
    void queryClient.invalidateQueries({ queryKey: ['outsourcing-list'] })
    void queryClient.invalidateQueries({ queryKey: ['case-outsourcing'] })
    if (msg) {
      setToast(msg)
      setTimeout(() => setToast(null), 3500)
    }
  }

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: number }) =>
      authedJson(`/api/v1/outsourcing/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => refreshAll(pickLang(lang, 'تم تحديث حالة الطلب.', 'Status updated.', 'Statut mis à jour.')),
  })

  const uploadFileMutation = useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('fileKind', 'DesignFile')
      const res = await authedFetch(`/api/v1/outsourcing/${id}/files`, { method: 'POST', body: fd })
      if (!res.ok) throw new Error('File upload failed')
    },
    onSuccess: () => refreshAll(pickLang(lang, 'تم رفع ملف التصنيع.', 'File uploaded.', 'Fichier téléversé.')),
  })

  const receiveMutation = useMutation({
    mutationFn: async (order: OutsourcingOrder) => {
      const items = order.items
        .map((it) => ({ outsourcingItemId: it.id, quantityReceived: Number(recQty[it.id] || 0) }))
        .filter((x) => x.quantityReceived > 0)
      const fd = new FormData()
      fd.append('itemsJson', JSON.stringify(items))
      fd.append('actualCost', recCost || '0')
      if (recInvNo.trim()) fd.append('supplierInvoiceNumber', recInvNo.trim())
      if (recNotes.trim()) fd.append('notes', recNotes.trim())
      if (recPhoto) fd.append('photo', recPhoto)
      const res = await authedFetch(`/api/v1/outsourcing/${order.id}/receive`, { method: 'POST', body: fd })
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(b?.detail ?? 'Receive failed')
      }
    },
    onSuccess: () => {
      setModalMode('none')
      setRecPhoto(null)
      refreshAll(pickLang(lang, 'تم تسجيل الاستلام بنجاح.', 'Receipt recorded.', 'Réception enregistrée.'))
    },
  })

  const qcMutation = useMutation({
    mutationFn: async (order: OutsourcingOrder) => {
      const fd = new FormData()
      fd.append('result', qcResult)
      fd.append('rejectionAction', qcResult === '0' ? '0' : qcRejectAction)
      if (qcNotes.trim()) fd.append('notes', qcNotes.trim())
      if (qcPhoto) fd.append('photo', qcPhoto)
      const res = await authedFetch(`/api/v1/outsourcing/${order.id}/inspect`, { method: 'POST', body: fd })
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(b?.detail ?? 'Inspection failed')
      }
    },
    onSuccess: () => {
      setModalMode('none')
      setQcPhoto(null)
      refreshAll(pickLang(lang, 'تم تسجيل نتيجة فحص الجودة.', 'QC Inspection saved.', 'Contrôle qualité enregistré.'))
    },
  })

  const payMutation = useMutation({
    mutationFn: (order: OutsourcingOrder) =>
      authedJson(`/api/v1/outsourcing/${order.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payAmount),
          method: Number(payMethod),
          referenceNumber: payRef.trim() || null,
          notes: payNotes.trim() || null,
        }),
      }),
    onSuccess: () => {
      setModalMode('none')
      setPayAmount('')
      setPayRef('')
      refreshAll(pickLang(lang, 'تم تسجيل دفعة المورد وتحديث القيود المحاسبية.', 'Supplier payment posted.', 'Paiement fournisseur enregistré.'))
    },
  })

  const regenLinkMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/outsourcing/${id}/share-link`, { method: 'POST', body: JSON.stringify({ expiresInDays: 14 }) }),
    onSuccess: () => refreshAll(pickLang(lang, 'تم توليد رابط جديد للمورد.', 'New supplier link generated.', 'Nouveau lien généré.')),
  })

  const revokeLinkMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/outsourcing/${id}/share-link`, { method: 'DELETE' }),
    onSuccess: () => refreshAll(pickLang(lang, 'تم إلغاء رابط المورد.', 'Supplier link revoked.', 'Lien révoqué.')),
  })

  const totalPendingPayables = orders.reduce((s, o) => s + o.remainingAmount, 0)
  const overdueCount = orders.filter((o) => o.isOverdue).length
  const activeCount = orders.filter((o) => o.status >= 1 && o.status <= 7).length

  const shareUrl = selected?.shareToken && !selected.shareRevoked
    ? `${window.location.origin}${appHref(`/supplier-order/${encodeURIComponent(selected.shareToken)}`)}`
    : ''

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-xl px-4 py-2.5 text-xs font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
          {toast}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SpotlightCard interactive={false} className="p-4">
          <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'إجمالي الطلبات', 'Total Orders', 'Total commandes')}</div>
          <div className="font-num mt-1 text-2xl font-black">{orders.length}</div>
        </SpotlightCard>
        <SpotlightCard interactive={false} className="p-4">
          <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'قيد التنفيذ / الاستلام', 'Active / Receiving', 'En cours')}</div>
          <div className="font-num mt-1 text-2xl font-black" style={{ color: 'var(--brand-teal-ink)' }}>{activeCount}</div>
        </SpotlightCard>
        <SpotlightCard interactive={false} className="p-4">
          <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'متأخرة لدى الموردين', 'Overdue at Suppliers', 'En retard')}</div>
          <div className="font-num mt-1 text-2xl font-black text-red-600">{overdueCount}</div>
        </SpotlightCard>
        <SpotlightCard interactive={false} className="p-4">
          <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'المستحقات المتبقية للموردين', 'Remaining Payables', 'Solde fournisseurs')}</div>
          <div className="font-num mt-1 text-2xl font-black">{fmtMoney(totalPendingPayables, lang)}</div>
        </SpotlightCard>
      </div>

      {/* Status Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setStatusFilter('')}
          className={`cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-bold ${statusFilter === '' ? 'btn-coral' : 'btn-surface'}`}
        >
          {pickLang(lang, 'الكل', 'All', 'Tous')}
        </button>
        {Object.entries(OUTSOURCING_STATUS_META).map(([k, v]) => (
          <button
            key={k}
            type="button"
            onClick={() => setStatusFilter(k)}
            className={`cursor-pointer rounded-xl px-2.5 py-1.5 text-[11px] font-bold ${statusFilter === k ? 'btn-coral' : 'btn-surface'}`}
          >
            {pickLang(lang, v.ar, v.en, v.fr)}
          </button>
        ))}
      </div>

      {/* Split Master-Detail */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-5">
          {listQuery.isLoading ? (
            <ListRowsSkeleton rows={5} />
          ) : orders.length === 0 ? (
            <SpotlightCard interactive={false} className="p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              <Factory weight="duotone" size={32} className="mx-auto mb-2 opacity-50" />
              {pickLang(lang, 'لا توجد طلبات تصنيع خارجي. أنشئ طلباً من داخل أي حالة.', 'No outsourcing orders yet. Create one from inside any Case.', 'Aucune commande de sous-traitance.')}
            </SpotlightCard>
          ) : (
            orders.map((o) => {
              const st = OUTSOURCING_STATUS_META[o.status] ?? OUTSOURCING_STATUS_META[0]
              const active = selected?.id === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelectedId(o.id)}
                  className="card-surface block w-full cursor-pointer space-y-1.5 rounded-2xl p-3.5 text-start transition"
                  style={{ borderColor: active ? 'var(--brand-teal-solid)' : 'var(--border-hairline)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-num text-sm font-black" dir="ltr">{o.requestNumber}</span>
                    <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{pickLang(lang, st.ar, st.en, st.fr)}</span>
                  </div>
                  <div className="text-xs font-bold">{o.supplierName} · <span dir="ltr">{o.caseNumber}</span></div>
                  <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    <span>{pickLang(lang, 'التسليم:', 'Due:', 'Échéance :')} {fmtDate(o.expectedDeliveryDateUtc, lang)} {o.isOverdue ? '⚠️' : ''}</span>
                    <span className="font-num font-bold">{fmtMoney(o.remainingAmount, lang)}</span>
                  </div>
                </button>
              )
            })
          )}
          <PaginationBar
            lang={lang}
            page={page}
            pageSize={OUTSOURCING_PAGE_SIZE}
            totalCount={totalOrders}
            onPageChange={setPage}
            isFetching={listQuery.isFetching}
          />
        </div>

        {/* Selected Order Full Detail */}
        <div className="lg:col-span-7">
          {selected && (
            <SpotlightCard interactive={false} className="space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <div>
                  <h3 className="font-num text-lg font-black" dir="ltr">{selected.requestNumber}</h3>
                  <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                    {selected.supplierName} · {pickLang(lang, 'الحالة:', 'Case:', 'Cas :')} <b dir="ltr">{selected.caseNumber}</b>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={selected.status}
                    onChange={(e) => statusMutation.mutate({ id: selected.id, status: Number(e.target.value) })}
                    className="rounded-xl border px-2.5 py-1.5 text-xs font-bold"
                    style={inputStyle}
                  >
                    {Object.entries(OUTSOURCING_STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>{pickLang(lang, v.ar, v.en, v.fr)}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const init: Record<string, string> = {}
                    selected.items.forEach((it) => { init[it.id] = String(it.quantityRemaining) })
                    setRecQty(init)
                    setRecCost(String(selected.agreedCost || selected.estimatedCost || 0))
                    setRecInvNo(selected.supplierInvoiceNumber ?? '')
                    setModalMode('receive')
                  }}
                  className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                >
                  <Package size={15} /> {pickLang(lang, 'استلام شغل (جزئي/كلي)', 'Record Receipt (Partial/Full)', 'Réceptionner')}
                </button>
                <button
                  type="button"
                  onClick={() => setModalMode('qc')}
                  className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                >
                  <ShieldCheck size={15} /> {pickLang(lang, 'فحص الجودة (QC)', 'Quality Inspection', 'Contrôle Qualité')}
                </button>
                {canPay && selected.remainingAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayAmount(String(selected.remainingAmount))
                      setModalMode('pay')
                    }}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                  >
                    <CurrencyCircleDollar size={15} /> {pickLang(lang, 'تسجيل دفعة للمورد', 'Record Payment', 'Payer fournisseur')}
                  </button>
                )}
              </div>

              {/* Secure Supplier Link */}
              <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black">{pickLang(lang, 'رابط مشاركة ملفات التصنيع للمورد (آمن ومعزول)', 'Secure Supplier Share Link (Isolated)', 'Lien sécurisé fournisseur')}</span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => regenLinkMutation.mutate(selected.id)} className="btn-surface cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-bold">
                      {pickLang(lang, 'توليد رابط جديد', 'Regenerate', 'Régénérer')}
                    </button>
                    {shareUrl && (
                      <button type="button" onClick={() => revokeLinkMutation.mutate(selected.id)} className="cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                        <Trash size={12} className="inline" /> {pickLang(lang, 'إلغاء', 'Revoke', 'Révoquer')}
                      </button>
                    )}
                  </div>
                </div>
                {shareUrl ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input readOnly dir="ltr" value={shareUrl} className="min-w-[200px] flex-1 rounded-lg border px-2.5 py-1.5 font-mono text-[11px]" style={inputStyle} />
                    <button
                      type="button"
                      onClick={() => { void navigator.clipboard.writeText(shareUrl); setCopiedId(selected.id); setTimeout(() => setCopiedId(null), 1800) }}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                    >
                      {copiedId === selected.id ? <Check size={13} /> : <Copy size={13} />} {pickLang(lang, 'نسخ', 'Copy', 'Copier')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const phone = (selected.supplierPhone ?? '').replace(/\D+/g, '')
                        window.open(`https://wa.me/${phone.startsWith('0') ? `2${phone}` : phone}?text=${encodeURIComponent(`${selected.requestNumber}\n${shareUrl}`)}`, '_blank', 'noopener,noreferrer')
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold text-white"
                      style={{ backgroundColor: '#16A34A' }}
                    >
                      <WhatsappLogo weight="fill" size={14} /> WhatsApp
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'الرابط ملغي — اضغط توليد رابط جديد.', 'Link revoked — click Regenerate.', 'Lien révoqué.')}</p>
                )}
              </div>

              {/* Items Table */}
              <div>
                <h4 className="mb-1.5 text-xs font-black">{pickLang(lang, 'البنود والكميات (Partial Receiving)', 'Outsourced Items & Quantities', 'Éléments sous-traités')}</h4>
                <div className="space-y-1.5">
                  {selected.items.map((it) => (
                    <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div>
                        <b>{it.serviceName}</b> · <bdi dir="ltr">{it.toothNumbersCsv}</bdi> · {it.material} ({it.shade})
                      </div>
                      <div className="font-num flex gap-2 text-[11px] font-bold">
                        <span>{pickLang(lang, 'مرسل:', 'Sent:', 'Envoyé :')} {it.quantitySent}</span>
                        <span style={{ color: 'var(--semantic-success)' }}>{pickLang(lang, 'مستلم:', 'Rec:', 'Reçu :')} {it.quantityReceived}</span>
                        <span style={{ color: 'var(--accent-coral-ink)' }}>{pickLang(lang, 'متبقي:', 'Rem:', 'Reste :')} {it.quantityRemaining}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financials Summary */}
              <div className="grid grid-cols-2 gap-2 rounded-xl border p-3 text-xs sm:grid-cols-4" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <div><div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'متفق عليه', 'Agreed', 'Convenu')}</div><b className="font-num">{fmtMoney(selected.agreedCost, lang)}</b></div>
                <div><div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'فعلي', 'Actual', 'Réel')}</div><b className="font-num">{fmtMoney(selected.actualCost, lang)}</b></div>
                <div><div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'مدفوع', 'Paid', 'Payé')}</div><b className="font-num text-emerald-600">{fmtMoney(selected.paidAmount, lang)}</b></div>
                <div><div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'متبقي', 'Remaining', 'Reste')}</div><b className="font-num text-red-600">{fmtMoney(selected.remainingAmount, lang)}</b></div>
              </div>

              {/* Files */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black">{pickLang(lang, 'ملفات التصميم والمرفقات المرسلة للمورد', 'Files Shared with Supplier', 'Fichiers partagés')} ({selected.files.length})</h4>
                  <label className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold">
                    <UploadSimple size={13} /> {pickLang(lang, 'رفع ملف', 'Upload File', 'Téléverser')}
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) uploadFileMutation.mutate({ id: selected.id, file: f })
                      }}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selected.files.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => void downloadAuthedFile(`/api/v1/outsourcing/${selected.id}/files/${f.id}/download`, f.fileName)}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                    >
                      <DownloadSimple size={12} /> <bdi dir="ltr">{f.fileName}</bdi>
                    </button>
                  ))}
                </div>
              </div>

              {/* Status History */}
              {selected.history.length > 0 && (
                <div className="space-y-1 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
                  <h4 className="text-xs font-black">{pickLang(lang, 'سجل التغييرات', 'Transition History', 'Historique')}</h4>
                  {selected.history.slice(0, 8).map((h) => {
                    const toMeta = OUTSOURCING_STATUS_META[h.toStatus] ?? OUTSOURCING_STATUS_META[0]
                    return (
                      <div key={h.id} className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                        <span>• <b>{pickLang(lang, toMeta.ar, toMeta.en, toMeta.fr)}</b> — {h.actorName} {h.notes ? `(${h.notes})` : ''}</span>
                        <span className="shrink-0 text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtDate(h.createdAtUtc, lang)}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </SpotlightCard>
          )}
        </div>
      </div>

      {/* Modals: Partial Receiving / QC / Payment */}
      {selected && modalMode !== 'none' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={() => setModalMode('none')}>
          <div className="bento-card w-full max-w-md space-y-3 rounded-2xl p-5" style={{ backgroundColor: 'var(--bg-surface-solid)' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">
                {modalMode === 'receive' && pickLang(lang, 'تسجيل استلام من المورد', 'Record Supplier Receipt', 'Enregistrer réception')}
                {modalMode === 'qc' && pickLang(lang, 'فحص الجودة (Quality Inspection)', 'Quality Inspection (QC)', 'Contrôle Qualité')}
                {modalMode === 'pay' && pickLang(lang, 'تسجيل دفعة للمورد', 'Record Supplier Payment', 'Paiement fournisseur')}
              </h3>
              <button type="button" onClick={() => setModalMode('none')} className="cursor-pointer"><X size={16} /></button>
            </div>

            {modalMode === 'receive' && (
              <>
                {selected.items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between gap-2 text-xs">
                    <span>{it.serviceName} ({pickLang(lang, `متبقي ${it.quantityRemaining}`, `rem ${it.quantityRemaining}`)})</span>
                    <input
                      type="number"
                      min="0"
                      max={it.quantityRemaining}
                      value={recQty[it.id] ?? '0'}
                      onChange={(e) => setRecQty((prev) => ({ ...prev, [it.id]: e.target.value }))}
                      className="w-20 rounded-xl border px-2 py-1 text-center text-xs"
                      style={inputStyle}
                    />
                  </div>
                ))}
                <input type="number" min="0" value={recCost} onChange={(e) => setRecCost(e.target.value)} placeholder={pickLang(lang, 'التكلفة الفعلية لهذه الدفعة', 'Actual cost', 'Coût réel')} className={inputCls} style={inputStyle} />
                <input value={recInvNo} onChange={(e) => setRecInvNo(e.target.value)} placeholder={pickLang(lang, 'رقم فاتورة المورد', 'Supplier invoice #', 'N° facture fournisseur')} className={inputCls} style={inputStyle} />
                <textarea rows={2} value={recNotes} onChange={(e) => setRecNotes(e.target.value)} placeholder={pickLang(lang, 'ملاحظات الاستلام', 'Receiving notes', 'Notes')} className={inputCls} style={inputStyle} />
                <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={(e) => setRecPhoto(e.target.files?.[0] ?? null)} className="text-[11px]" />
                <button type="button" disabled={receiveMutation.isPending} onClick={() => receiveMutation.mutate(selected)} className="btn-coral w-full cursor-pointer rounded-xl py-2 text-xs font-bold">
                  <CheckCircle size={14} className="inline" /> {pickLang(lang, 'تأكيد الاستلام', 'Confirm Receipt', 'Confirmer')}
                </button>
              </>
            )}

            {modalMode === 'qc' && (
              <>
                <select value={qcResult} onChange={(e) => setQcResult(e.target.value)} className={inputCls} style={inputStyle}>
                  <option value="0">{pickLang(lang, 'اعتماد الجودة وإعادة البند لمسار المعمل', 'Approve QC & Return to Lab Workflow', 'Approuver CQ')}</option>
                  <option value="1">{pickLang(lang, 'رفض الجودة (Reject)', 'Reject QC', 'Rejeter CQ')}</option>
                  <option value="2">{pickLang(lang, 'طلب إعادة شغل من المورد (Rework)', 'Request Rework', 'Demander reprise')}</option>
                </select>
                {qcResult !== '0' && (
                  <select value={qcRejectAction} onChange={(e) => setQcRejectAction(e.target.value)} className={inputCls} style={inputStyle}>
                    <option value="1">{pickLang(lang, 'إرجاع البند للمورد لإعادة التنفيذ', 'Return to Supplier for Rework', 'Retour au fournisseur')}</option>
                    <option value="2">{pickLang(lang, 'إعادة التصنيع داخل المعمل', 'Remake In-House', 'Refaire en interne')}</option>
                  </select>
                )}
                <textarea rows={3} value={qcNotes} onChange={(e) => setQcNotes(e.target.value)} placeholder={pickLang(lang, 'ملاحظات فحص الجودة...', 'Inspection notes...', 'Notes CQ...')} className={inputCls} style={inputStyle} />
                <input type="file" accept=".png,.jpg,.jpeg,.webp" onChange={(e) => setQcPhoto(e.target.files?.[0] ?? null)} className="text-[11px]" />
                <button type="button" disabled={qcMutation.isPending} onClick={() => qcMutation.mutate(selected)} className="btn-coral w-full cursor-pointer rounded-xl py-2 text-xs font-bold">
                  {pickLang(lang, 'حفظ قرار الجودة', 'Save QC Decision', 'Enregistrer décision')}
                </button>
              </>
            )}

            {modalMode === 'pay' && (
              <>
                <input type="number" min="0.01" max={selected.remainingAmount} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder={pickLang(lang, 'المبلغ', 'Amount', 'Montant')} className={inputCls} style={inputStyle} />
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className={inputCls} style={inputStyle}>
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{pickLang(lang, v.ar, v.en, v.fr)}</option>
                  ))}
                </select>
                <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder={pickLang(lang, 'رقم المرجع / التحويل', 'Reference #', 'Référence')} className={inputCls} style={inputStyle} />
                <input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder={pickLang(lang, 'ملاحظات', 'Notes', 'Notes')} className={inputCls} style={inputStyle} />
                <button type="button" disabled={!Number(payAmount) || payMutation.isPending} onClick={() => payMutation.mutate(selected)} className="btn-coral w-full cursor-pointer rounded-xl py-2 text-xs font-bold">
                  {pickLang(lang, 'تأكيد السداد', 'Confirm Payment', 'Confirmer paiement')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
