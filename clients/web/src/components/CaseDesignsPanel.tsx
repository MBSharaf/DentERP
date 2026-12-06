import { CheckCircle, DownloadSimple, Eye, UploadSimple, XCircle } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { authedFetch, authedJson, downloadAuthedFile } from '../api/client'
import type { Lang } from '../i18n/translations'

// Matches DentERP.Domain.Entities.DesignReviewStatus / DesignDirection
// (order matters: the index is the server's numeric enum value)
const DESIGN_STATUS_NAMES = ['PendingReview', 'Approved', 'Rejected', 'Shared'] as const
const DESIGN_DIRECTION_NAMES = ['LabToDoctor', 'DoctorToLab'] as const
const statusValue = (name: (typeof DESIGN_STATUS_NAMES)[number]) => DESIGN_STATUS_NAMES.indexOf(name)
const directionValue = (name: (typeof DESIGN_DIRECTION_NAMES)[number]) => DESIGN_DIRECTION_NAMES.indexOf(name)

export const DesignStatus = {
  PendingReview: statusValue('PendingReview'),
  Approved: statusValue('Approved'),
  Rejected: statusValue('Rejected'),
  Shared: statusValue('Shared'),
}
export const DesignDirection = {
  LabToDoctor: directionValue('LabToDoctor'),
  DoctorToLab: directionValue('DoctorToLab'),
}

const STATUS_META: Record<number, { ar: string; en: string; bg: string; fg: string }> = {
  [DesignStatus.PendingReview]: { ar: 'في انتظار رد الدكتور', en: 'Awaiting doctor', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  [DesignStatus.Approved]: { ar: 'مقبول', en: 'Approved', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  [DesignStatus.Rejected]: { ar: 'مرفوض', en: 'Rejected', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  [DesignStatus.Shared]: { ar: 'ملف من الدكتور', en: 'From doctor', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
}

const MIN_REASON_LENGTH = 3
const BYTES_PER_KB = 1024

export interface CaseDesignDto {
  id: string
  caseId: string
  version: number
  direction: number
  fileName: string
  sizeBytes: number
  message?: string | null
  uploadedByName: string
  uploadedAtUtc: string
  status: number
  rejectionReason?: string | null
  reviewedByName?: string | null
  reviewedAtUtc?: string | null
}

export interface DesignEndpoints {
  list: string
  upload: string
  download: (designId: string) => string
  approve?: (designId: string) => string
  reject?: (designId: string) => string
}

function fmtDateTime(iso: string, lang: Lang) {
  return new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

/**
 * Design (HTML) exchange for one case. Used by the lab (upload for approval) and the doctor portal
 * (approve / reject with a mandatory reason, or send a file back).
 */
export function CaseDesignsPanel({ lang, endpoints, uploadLabel }: { lang: Lang; endpoints: DesignEndpoints; uploadLabel: string }) {
  const ar = lang === 'ar'
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [inputKey, setInputKey] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState<{ name: string; html: string } | null>(null)

  const designsQuery = useQuery({
    queryKey: ['case-designs', endpoints.list],
    queryFn: () => authedJson<CaseDesignDto[]>(endpoints.list),
  })
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['case-designs', endpoints.list] })

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      const res = await authedFetch(endpoints.upload, { method: 'POST', body: fd })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(body?.detail ?? (ar ? 'فشل رفع الملف' : 'Upload failed'))
      }
    },
    onSuccess: () => {
      setError(null)
      refresh()
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const reviewMutation = useMutation({
    mutationFn: ({ url, body }: { url: string; body?: unknown }) =>
      authedJson(url, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
    onSuccess: () => {
      setRejecting(null)
      setReason('')
      setError(null)
      refresh()
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const openPreview = async (d: CaseDesignDto) => {
    const res = await authedFetch(endpoints.download(d.id))
    if (res.ok) setPreview({ name: d.fileName, html: await res.text() })
  }

  const designs = designsQuery.data ?? []

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          {ar ? 'ملفات التصميم HTML فقط.' : 'HTML design files only.'}
        </p>
        <input
          key={inputKey}
          ref={fileRef}
          type="file"
          accept=".html,.htm,text/html"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) uploadMutation.mutate(f)
            // Remount the input so picking the same file again still fires onChange.
            setInputKey((k) => k + 1)
          }}
        />
        <button
          type="button"
          disabled={uploadMutation.isPending}
          onClick={() => fileRef.current?.click()}
          className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
        >
          <UploadSimple weight="bold" size={14} />
          {uploadLabel}
        </button>
      </div>

      {error && <p className="text-xs font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>{error}</p>}

      {designs.length === 0 && !designsQuery.isLoading && (
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{ar ? 'لا توجد ملفات تصميم بعد.' : 'No design files yet.'}</p>
      )}

      <ul className="space-y-2">
        {designs.map((d) => {
          const st = STATUS_META[d.status] ?? STATUS_META[DesignStatus.PendingReview]
          const canReview = d.status === DesignStatus.PendingReview && d.direction === DesignDirection.LabToDoctor && endpoints.approve && endpoints.reject
          return (
            <li key={d.id} className="space-y-2 rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-bold" dir="ltr">{d.fileName}</div>
                  <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    v{d.version} · {d.uploadedByName} · {fmtDateTime(d.uploadedAtUtc, lang)} · {Math.ceil(d.sizeBytes / BYTES_PER_KB)} KB
                  </div>
                </div>
                <span className="rounded-lg px-2 py-1 text-[11px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                  {ar ? st.ar : st.en}
                </span>
              </div>

              {d.message && <p style={{ color: 'var(--ink-secondary)' }}>{d.message}</p>}
              {d.status === DesignStatus.Rejected && d.rejectionReason && (
                <p className="rounded-lg px-2 py-1.5 font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                  {ar ? 'سبب الرفض: ' : 'Reason: '}
                  {d.rejectionReason}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void openPreview(d)} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold">
                  <Eye size={13} /> {ar ? 'عرض' : 'View'}
                </button>
                <button type="button" onClick={() => void downloadAuthedFile(endpoints.download(d.id), d.fileName)} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold">
                  <DownloadSimple size={13} /> {ar ? 'تحميل' : 'Download'}
                </button>
                {canReview && (
                  <>
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ url: endpoints.approve!(d.id) })}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
                    >
                      <CheckCircle weight="fill" size={13} /> {ar ? 'قبول التصميم' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejecting(rejecting === d.id ? null : d.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
                    >
                      <XCircle weight="fill" size={13} /> {ar ? 'رفض' : 'Reject'}
                    </button>
                  </>
                )}
              </div>

              {rejecting === d.id && (
                <div className="space-y-2">
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    placeholder={ar ? 'اكتب سبب الرفض (إجباري)…' : 'Reason for rejection (required)…'}
                    className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  />
                  <button
                    type="button"
                    disabled={reason.trim().length < MIN_REASON_LENGTH || reviewMutation.isPending}
                    onClick={() => reviewMutation.mutate({ url: endpoints.reject!(d.id), body: { reason } })}
                    className="btn-coral cursor-pointer rounded-xl px-4 py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    {ar ? 'تأكيد الرفض' : 'Confirm rejection'}
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {preview && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/70 p-4" onClick={() => setPreview(null)}>
          <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col overflow-hidden rounded-2xl" style={{ backgroundColor: 'var(--bg-surface-1)' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-4 py-2 text-xs font-bold" style={{ borderColor: 'var(--border-hairline)' }}>
              <span dir="ltr">{preview.name}</span>
              <button type="button" onClick={() => setPreview(null)} className="btn-surface cursor-pointer rounded-lg px-3 py-1">
                {ar ? 'إغلاق' : 'Close'}
              </button>
            </div>
            {/* Scripts may run (3D viewers need them) but in an opaque origin: no access to the app, its storage or tokens. */}
            <iframe title={preview.name} srcDoc={preview.html} sandbox="allow-scripts" className="h-full w-full flex-1 bg-white" />
          </div>
        </div>
      )}
    </div>
  )
}
