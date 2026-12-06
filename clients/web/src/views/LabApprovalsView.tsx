import { CheckCircle, Phone, XCircle } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import type { Lang } from '../i18n/translations'

// Matches DentERP.Domain.Enums.LabApprovalStatus (index = numeric value)
const APPROVAL_NAMES = ['Approved', 'PendingApproval', 'Rejected'] as const
type ApprovalName = (typeof APPROVAL_NAMES)[number]
export const approvalValue = (name: ApprovalName) => APPROVAL_NAMES.indexOf(name)

const MIN_REASON_LENGTH = 3
const PAGE_SIZE = 50

interface LabApprovalRequest {
  labId: string
  labNameAr: string
  labNameEn: string
  ownerName: string
  ownerEmail: string
  phone: string
  governorate: string
  city: string
  registeredAtUtc: string
  status: number
  rejectionReason?: string | null
  notes?: string | null
  reviewedByName?: string | null
  reviewedAtUtc?: string | null
}

const TABS: { name: ApprovalName; ar: string; en: string }[] = [
  { name: 'PendingApproval', ar: 'في الانتظار', en: 'Pending' },
  { name: 'Rejected', ar: 'مرفوضة', en: 'Rejected' },
  { name: 'Approved', ar: 'تمت الموافقة', en: 'Approved' },
]

const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }

function fmtDateTime(iso: string, lang: Lang) {
  return new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

function RequestCard({ r, lang, onDone }: { r: LabApprovalRequest; lang: Lang; onDone: () => void }) {
  const ar = lang === 'ar'
  const [notes, setNotes] = useState('')
  const [reason, setReason] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const reviewable = r.status !== approvalValue('Approved')

  const mutation = useMutation({
    mutationFn: ({ action, body }: { action: 'approve' | 'reject'; body: unknown }) =>
      authedJson(`/api/v1/admin/lab-approvals/${r.labId}/${action}`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: onDone,
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  return (
    <li className="card-surface space-y-3 rounded-2xl p-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-sm font-black">{ar ? r.labNameAr : r.labNameEn}</div>
          <div style={{ color: 'var(--ink-secondary)' }}>
            {r.ownerName} · <bdi dir="ltr">{r.ownerEmail}</bdi>
          </div>
          <div style={{ color: 'var(--ink-muted)' }}>
            {r.governorate} · {r.city} · {fmtDateTime(r.registeredAtUtc, lang)}
          </div>
        </div>
        <a
          href={`tel:${r.phone}`}
          className="btn-surface inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold"
          style={{ color: 'var(--brand-teal-ink)' }}
        >
          <Phone size={14} /> <bdi dir="ltr">{r.phone}</bdi>
        </a>
      </div>

      {r.rejectionReason && (
        <p className="rounded-lg px-2 py-1.5 font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
          {ar ? 'سبب الرفض: ' : 'Reason: '}
          {r.rejectionReason}
        </p>
      )}
      {r.reviewedByName && r.reviewedAtUtc && (
        <p style={{ color: 'var(--ink-muted)' }}>
          {ar ? 'راجعه: ' : 'Reviewed by: '}
          {r.reviewedByName} · {fmtDateTime(r.reviewedAtUtc, lang)}
          {r.notes && ` · ${r.notes}`}
        </p>
      )}

      {reviewable && (
        <div className="space-y-2">
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={ar ? 'ملاحظات المكالمة (اختياري)' : 'Call notes (optional)'} className={inputCls} style={inputStyle} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ action: 'approve', body: { notes } })}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 font-bold disabled:opacity-50"
              style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
            >
              <CheckCircle weight="fill" size={14} /> {ar ? 'موافقة وبدء الفترة التجريبية' : 'Approve & start trial'}
            </button>
            {r.status === approvalValue('PendingApproval') && (
              <button
                type="button"
                onClick={() => setRejecting(!rejecting)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 font-bold"
                style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
              >
                <XCircle weight="fill" size={14} /> {ar ? 'رفض' : 'Reject'}
              </button>
            )}
          </div>
          {rejecting && (
            <div className="flex flex-wrap gap-2">
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={ar ? 'سبب الرفض (إجباري)' : 'Reason (required)'} className={`${inputCls} flex-1`} style={inputStyle} />
              <button
                type="button"
                disabled={reason.trim().length < MIN_REASON_LENGTH || mutation.isPending}
                onClick={() => mutation.mutate({ action: 'reject', body: { reason } })}
                className="btn-coral cursor-pointer rounded-lg px-3 py-1.5 font-bold disabled:opacity-50"
              >
                {ar ? 'تأكيد الرفض' : 'Confirm'}
              </button>
            </div>
          )}
          {error && <p className="font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>{error}</p>}
        </div>
      )}
    </li>
  )
}

/** Platform queue of new lab sign-ups: call the lab, then approve (trial starts) or reject. */
export default function LabApprovalsView({ lang }: { lang: Lang }) {
  const ar = lang === 'ar'
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<ApprovalName>('PendingApproval')

  const query = useQuery({
    queryKey: ['lab-approvals', tab],
    queryFn: () =>
      authedJson<{ items: LabApprovalRequest[]; totalCount: number }>(
        `/api/v1/admin/lab-approvals?status=${tab}&pageSize=${PAGE_SIZE}`,
      ),
  })
  const items = query.data?.items ?? []
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['lab-approvals'] })

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold">{ar ? 'طلبات المعامل الجديدة' : 'New lab requests'}</h1>
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          {ar ? 'اتصل بالمعمل الأول، وبعدين وافق أو ارفض. الفترة التجريبية بتبدأ من لحظة الموافقة.' : 'Call the lab first, then approve or reject. The trial starts on approval.'}
        </p>
      </div>
      <div className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.name}
            type="button"
            onClick={() => setTab(t.name)}
            className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
            style={{
              backgroundColor: tab === t.name ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
              color: tab === t.name ? 'var(--brand-teal-ink)' : 'var(--ink-secondary)',
            }}
          >
            {ar ? t.ar : t.en}
            {tab === t.name && query.data ? ` (${query.data.totalCount})` : ''}
          </button>
        ))}
      </div>
      {!query.isLoading && items.length === 0 && (
        <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>{ar ? 'مفيش طلبات هنا.' : 'Nothing here.'}</p>
      )}
      <ul className="space-y-3">
        {items.map((r) => (
          <RequestCard key={r.labId} r={r} lang={lang} onDone={refresh} />
        ))}
      </ul>
    </div>
  )
}
