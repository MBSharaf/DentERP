import {
  ArrowBendUpLeft,
  ChatCircleText,
  CheckCircle,
  CubeTransparent,
  DownloadSimple,
  Eye,
  PaperPlaneTilt,
  UploadSimple,
  Wrench,
  XCircle,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useRef, useState } from 'react'
import { authedFetch, authedJson, downloadAuthedFile } from '../api/client'
import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'

const StlViewerModal = lazy(() => import('./StlViewerModal').then((m) => ({ default: m.StlViewerModal })))

// Matches Denttag.Domain.Entities.DesignReviewStatus / DesignDirection
const DESIGN_STATUS_NAMES = ['PendingReview', 'Approved', 'Rejected', 'Shared', 'Draft', 'ModificationRequested'] as const
const DESIGN_DIRECTION_NAMES = ['LabToDoctor', 'DoctorToLab'] as const
const statusValue = (name: (typeof DESIGN_STATUS_NAMES)[number]) => DESIGN_STATUS_NAMES.indexOf(name)
const directionValue = (name: (typeof DESIGN_DIRECTION_NAMES)[number]) => DESIGN_DIRECTION_NAMES.indexOf(name)

export const DesignStatus = {
  PendingReview: statusValue('PendingReview'),
  Approved: statusValue('Approved'),
  Rejected: statusValue('Rejected'),
  Shared: statusValue('Shared'),
  Draft: statusValue('Draft'),
  ModificationRequested: statusValue('ModificationRequested'),
}
export const DesignDirection = {
  LabToDoctor: directionValue('LabToDoctor'),
  DoctorToLab: directionValue('DoctorToLab'),
}

const STATUS_META: Record<number, { ar: string; en: string; fr: string; bg: string; fg: string }> = {
  [DesignStatus.PendingReview]: { ar: 'بانتظار موافقة الطبيب', en: 'Pending Approval', fr: 'En attente d’approbation', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  [DesignStatus.Approved]: { ar: 'معتمد من الطبيب', en: 'Approved', fr: 'Approuvé', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  [DesignStatus.Rejected]: { ar: 'مرفوض', en: 'Rejected', fr: 'Rejeté', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  [DesignStatus.Shared]: { ar: 'ملف من الطبيب', en: 'From Doctor', fr: 'Du dentiste', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
  [DesignStatus.Draft]: { ar: 'مسودة (لم تُرسل)', en: 'Draft (Not Sent)', fr: 'Brouillon', bg: 'var(--bg-surface-2)', fg: 'var(--ink-secondary)' },
  [DesignStatus.ModificationRequested]: { ar: 'مطلوب تعديل', en: 'Modification Requested', fr: 'Modification demandée', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
}

const MIN_REASON_LENGTH = 3
const BYTES_PER_KB = 1024
const ACCEPTED_EXTS = '.stl,.obj,.ply,.pdf,.png,.jpg,.jpeg,.webp,.html,.htm'

export interface DesignCommentDto {
  id: string
  authorType: number
  authorName: string
  comment: string
  hasReferenceImage: boolean
  referenceFileName?: string | null
  createdAtUtc: string
}

export interface CaseDesignDto {
  id: string
  caseId: string
  version: number
  direction: number
  fileName: string
  extension?: string
  contentType?: string
  sizeBytes: number
  message?: string | null
  uploadedByName: string
  uploadedAtUtc: string
  status: number
  isSentToDoctor?: boolean
  sentToDoctorAtUtc?: string | null
  revisionOfDesignId?: string | null
  rejectionReason?: string | null
  reviewedByName?: string | null
  reviewedAtUtc?: string | null
  hasReferenceAttachment?: boolean
  referenceAttachmentFileName?: string | null
  comments?: DesignCommentDto[]
}

export interface DesignEndpoints {
  list: string
  upload: string
  download: (designId: string) => string
  sendForApproval?: (designId: string) => string
  approve?: (designId: string) => string
  reject?: (designId: string) => string
  requestModification?: (designId: string) => string
  addComment?: (designId: string) => string
  commentAttachment?: (designId: string, commentId: string) => string
  referenceDownload?: (designId: string) => string
}

function fmtDateTime(iso: string, lang: Lang) {
  const loc = lang === 'ar' ? 'ar-EG' : lang === 'fr' ? 'fr-FR' : 'en-GB'
  return new Date(iso).toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' })
}

function extOf(name: string): string {
  const idx = name.lastIndexOf('.')
  return idx >= 0 ? name.slice(idx).toLowerCase() : ''
}

export function CaseDesignsPanel({
  lang,
  endpoints,
  uploadLabel,
  mode = 'lab',
  allowDownloads = true,
  allowComments = true,
  allowApprove = true,
  allowModification = true,
  onDesignChanged,
}: {
  lang: Lang
  endpoints: DesignEndpoints
  uploadLabel: string
  mode?: 'lab' | 'doctor'
  allowDownloads?: boolean
  allowComments?: boolean
  allowApprove?: boolean
  allowModification?: boolean
  onDesignChanged?: () => void
}) {
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [inputKey, setInputKey] = useState(0)
  const [designerNote, setDesignerNote] = useState('')
  const [sendImmediately, setSendImmediately] = useState(true)
  const [revisionOfId, setRevisionOfId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [modDesignId, setModDesignId] = useState<string | null>(null)
  const [modReason, setModReason] = useState('')
  const [modRefFile, setModRefFile] = useState<File | null>(null)

  const [commentDesignId, setCommentDesignId] = useState<string | null>(null)
  const [commentText, setCommentText] = useState('')
  const [commentFile, setCommentFile] = useState<File | null>(null)

  const [htmlPreview, setHtmlPreview] = useState<{ name: string; html: string } | null>(null)
  const [viewerDesign, setViewerDesign] = useState<CaseDesignDto | null>(null)

  const designsQuery = useQuery({
    queryKey: ['case-designs', endpoints.list],
    queryFn: () => authedJson<CaseDesignDto[]>(endpoints.list),
  })

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['case-designs', endpoints.list] })
    onDesignChanged?.()
  }

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      if (designerNote.trim()) fd.append('message', designerNote.trim())
      if (mode === 'lab') {
        fd.append('sendForApproval', String(sendImmediately))
        if (revisionOfId) fd.append('revisionOfDesignId', revisionOfId)
      }
      const res = await authedFetch(endpoints.upload, { method: 'POST', body: fd })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(body?.detail ?? pickLang(lang, 'فشل رفع الملف', 'Upload failed', 'Échec du téléversement'))
      }
    },
    onSuccess: () => {
      setError(null)
      setDesignerNote('')
      setRevisionOfId(null)
      refresh()
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const sendForApprovalMutation = useMutation({
    mutationFn: (designId: string) => authedJson(endpoints.sendForApproval!(designId), { method: 'POST' }),
    onSuccess: () => {
      setError(null)
      refresh()
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const approveMutation = useMutation({
    mutationFn: (designId: string) => authedJson(endpoints.approve!(designId), { method: 'POST' }),
    onSuccess: () => {
      setError(null)
      refresh()
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const modMutation = useMutation({
    mutationFn: async (designId: string) => {
      if (endpoints.requestModification) {
        const fd = new FormData()
        fd.append('reason', modReason.trim())
        if (modRefFile) fd.append('referenceImage', modRefFile)
        const res = await authedFetch(endpoints.requestModification(designId), { method: 'POST', body: fd })
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { detail?: string } | null
          throw new Error(body?.detail ?? 'Request failed')
        }
      } else if (endpoints.reject) {
        await authedJson(endpoints.reject(designId), { method: 'POST', body: JSON.stringify({ reason: modReason.trim() }) })
      }
    },
    onSuccess: () => {
      setModDesignId(null)
      setModReason('')
      setModRefFile(null)
      setError(null)
      refresh()
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const commentMutation = useMutation({
    mutationFn: async (designId: string) => {
      const fd = new FormData()
      fd.append('comment', commentText.trim())
      if (commentFile) fd.append('referenceImage', commentFile)
      const res = await authedFetch(endpoints.addComment!(designId), { method: 'POST', body: fd })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(body?.detail ?? 'Comment failed')
      }
    },
    onSuccess: () => {
      setCommentText('')
      setCommentFile(null)
      setError(null)
      refresh()
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const openPreview = async (d: CaseDesignDto) => {
    const ext = (d.extension ?? extOf(d.fileName)).toLowerCase()
    if (ext === '.html' || ext === '.htm') {
      const res = await authedFetch(endpoints.download(d.id))
      if (res.ok) setHtmlPreview({ name: d.fileName, html: await res.text() })
      return
    }
    setViewerDesign(d)
  }

  const designs = designsQuery.data ?? []

  return (
    <div className="space-y-3">
      {/* Upload Bar */}
      <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
            {pickLang(
              lang,
              'الصيغ المدعومة: STL · OBJ · PLY · PDF · PNG · JPG · HTML (حتى 50 MB)',
              'Supported: STL · OBJ · PLY · PDF · PNG · JPG · HTML (up to 50 MB)',
              'Formats acceptés : STL · OBJ · PLY · PDF · PNG · JPG · HTML (max 50 Mo)',
            )}
          </p>
          {revisionOfId && (
            <span className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
              {pickLang(lang, 'رفع إصدار جديد مرتبط بطلب التعديل', 'Uploading new revision', 'Téléversement d’une révision')}
              <button type="button" onClick={() => setRevisionOfId(null)} className="cursor-pointer underline">
                ×
              </button>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={designerNote}
            onChange={(e) => setDesignerNote(e.target.value)}
            placeholder={pickLang(lang, 'ملاحظات على هذا الإصدار (اختياري)...', 'Notes for this version (optional)...', 'Notes sur cette version (optionnel)...')}
            className="min-w-[180px] flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none"
            style={{ backgroundColor: 'var(--bg-surface-1)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
          />
          {mode === 'lab' && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold">
              <input type="checkbox" checked={sendImmediately} onChange={(e) => setSendImmediately(e.target.checked)} className="accent-[#0D9488]" />
              {pickLang(lang, 'إرسال للطبيب فوراً', 'Send to doctor now', 'Envoyer au dentiste')}
            </label>
          )}
          <input
            key={inputKey}
            ref={fileRef}
            type="file"
            accept={ACCEPTED_EXTS}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) uploadMutation.mutate(f)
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
            {uploadMutation.isPending ? pickLang(lang, 'جاري الرفع...', 'Uploading...', 'Envoi...') : uploadLabel}
          </button>
        </div>
      </div>

      {error && <p className="text-xs font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>{error}</p>}

      {designs.length === 0 && !designsQuery.isLoading && (
        <p className="py-4 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(lang, 'لا توجد إصدارات تصميم بعد.', 'No design versions uploaded yet.', 'Aucune version de conception pour le moment.')}
        </p>
      )}

      {/* Version History List (Immutable v1, v2, v3...) */}
      <ul className="space-y-2.5">
        {designs.map((d) => {
          const st = STATUS_META[d.status] ?? STATUS_META[DesignStatus.PendingReview]
          const ext = (d.extension ?? extOf(d.fileName)).toLowerCase()
          const is3d = ['.stl', '.obj', '.ply'].includes(ext)
          const canDoctorReview =
            mode === 'doctor' &&
            d.status === DesignStatus.PendingReview &&
            d.direction === DesignDirection.LabToDoctor &&
            Boolean(endpoints.approve)
          const canLabSend = mode === 'lab' && d.status === DesignStatus.Draft && Boolean(endpoints.sendForApproval)
          const canUploadRevision =
            mode === 'lab' && (d.status === DesignStatus.ModificationRequested || d.status === DesignStatus.Rejected)

          return (
            <li key={d.id} className="space-y-2.5 rounded-2xl border p-3.5 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-1)' }}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md px-2 py-0.5 text-[10px] font-black" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                      v{d.version}
                    </span>
                    <span className="truncate font-bold" dir="ltr">{d.fileName}</span>
                    {is3d && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-[#0D9488]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E]">
                        <CubeTransparent size={11} /> 3D
                      </span>
                    )}
                    {d.revisionOfDesignId && (
                      <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--ink-muted)' }}>
                        {pickLang(lang, 'إصدار معدل', 'Revision', 'Révision')}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {d.uploadedByName} · {fmtDateTime(d.uploadedAtUtc, lang)} · {Math.ceil(d.sizeBytes / BYTES_PER_KB)} KB
                    {d.reviewedByName && d.reviewedAtUtc && (
                      <> · {pickLang(lang, 'المراجعة:', 'Reviewed:', 'Révisé :')} {d.reviewedByName} ({fmtDateTime(d.reviewedAtUtc, lang)})</>
                    )}
                  </div>
                </div>
                <span className="rounded-lg px-2.5 py-1 text-[11px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                  {pickLang(lang, st.ar, st.en, st.fr)}
                </span>
              </div>

              {d.message && <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>{d.message}</p>}

              {(d.status === DesignStatus.Rejected || d.status === DesignStatus.ModificationRequested) && d.rejectionReason && (
                <div className="space-y-1 rounded-xl px-3 py-2" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                  <p className="font-bold">
                    {pickLang(lang, 'سبب طلب التعديل / الرفض: ', 'Modification / Rejection Reason: ', 'Motif de modification / rejet : ')}
                    {d.rejectionReason}
                  </p>
                  {d.hasReferenceAttachment && endpoints.referenceDownload && (
                    <button
                      type="button"
                      onClick={() => void downloadAuthedFile(endpoints.referenceDownload!(d.id), d.referenceAttachmentFileName ?? 'reference')}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold underline"
                    >
                      <DownloadSimple size={12} /> {d.referenceAttachmentFileName ?? pickLang(lang, 'تحميل الصورة المرجعية', 'Download Reference Image', 'Télécharger image de référence')}
                    </button>
                  )}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-1.5">
                {allowDownloads && (
                  <>
                    <button type="button" onClick={() => void openPreview(d)} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold">
                      <Eye size={13} /> {is3d ? pickLang(lang, 'معاينة 3D', '3D Preview', 'Aperçu 3D') : pickLang(lang, 'عرض', 'Preview', 'Aperçu')}
                    </button>
                    <button type="button" onClick={() => void downloadAuthedFile(endpoints.download(d.id), d.fileName)} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold">
                      <DownloadSimple size={13} /> {pickLang(lang, 'تحميل', 'Download', 'Télécharger')}
                    </button>
                  </>
                )}

                {canLabSend && (
                  <button
                    type="button"
                    disabled={sendForApprovalMutation.isPending}
                    onClick={() => sendForApprovalMutation.mutate(d.id)}
                    className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-bold"
                  >
                    <PaperPlaneTilt weight="fill" size={13} />
                    {pickLang(lang, 'إرسال لموافقة الطبيب', 'Send for Doctor Approval', 'Envoyer pour approbation')}
                  </button>
                )}

                {canUploadRevision && (
                  <button
                    type="button"
                    onClick={() => {
                      setRevisionOfId(d.id)
                      fileRef.current?.click()
                    }}
                    className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-bold"
                  >
                    <ArrowBendUpLeft weight="bold" size={13} />
                    {pickLang(lang, 'رفع إصدار معدل جديد', 'Upload New Revision', 'Nouvelle révision')}
                  </button>
                )}

                {canDoctorReview && allowApprove && (
                  <button
                    type="button"
                    disabled={approveMutation.isPending}
                    onClick={() => approveMutation.mutate(d.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
                  >
                    <CheckCircle weight="fill" size={14} /> {pickLang(lang, 'اعتماد التصميم', 'Approve Design', 'Approuver')}
                  </button>
                )}

                {canDoctorReview && allowModification && (
                  <button
                    type="button"
                    onClick={() => setModDesignId(modDesignId === d.id ? null : d.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
                  >
                    <Wrench weight="fill" size={13} /> {pickLang(lang, 'طلب تعديل', 'Request Modification', 'Demander modification')}
                  </button>
                )}

                {allowComments && endpoints.addComment && (
                  <button
                    type="button"
                    onClick={() => setCommentDesignId(commentDesignId === d.id ? null : d.id)}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                  >
                    <ChatCircleText size={13} />
                    {pickLang(lang, 'تعليق', 'Comment', 'Commenter')} ({d.comments?.length ?? 0})
                  </button>
                )}
              </div>

              {/* Request Modification Drawer */}
              {modDesignId === d.id && (
                <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--accent-coral)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <textarea
                    value={modReason}
                    onChange={(e) => setModReason(e.target.value)}
                    rows={3}
                    placeholder={pickLang(lang, 'اكتب تفاصيل التعديل المطلوب (إجباري)...', 'Describe required modification (mandatory)...', 'Décrivez la modification demandée (obligatoire)...')}
                    className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-surface-1)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="cursor-pointer text-[11px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                      {pickLang(lang, 'صورة مرجعية (اختياري): ', 'Reference image (optional): ', 'Image de référence (optionnel) : ')}
                      <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={(e) => setModRefFile(e.target.files?.[0] ?? null)} className="text-[11px]" />
                    </label>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setModDesignId(null)} className="btn-surface cursor-pointer rounded-lg px-3 py-1.5 text-[11px] font-bold">
                        <XCircle size={13} className="inline" /> {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
                      </button>
                      <button
                        type="button"
                        disabled={modReason.trim().length < MIN_REASON_LENGTH || modMutation.isPending}
                        onClick={() => modMutation.mutate(d.id)}
                        className="btn-coral cursor-pointer rounded-lg px-4 py-1.5 text-[11px] font-bold disabled:opacity-50"
                      >
                        {pickLang(lang, 'إرسال طلب التعديل', 'Submit Modification Request', 'Envoyer la demande')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Comments Thread on Version */}
              {(commentDesignId === d.id || (d.comments && d.comments.length > 0)) && (
                <div className="space-y-1.5 border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
                  {d.comments?.map((cm) => (
                    <div key={cm.id} className="rounded-lg px-2.5 py-1.5 text-[11px]" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{cm.authorName}</span>
                        <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtDateTime(cm.createdAtUtc, lang)}</span>
                      </div>
                      <p className="mt-0.5">{cm.comment}</p>
                      {cm.hasReferenceImage && endpoints.commentAttachment && allowDownloads && (
                        <button
                          type="button"
                          onClick={() => void downloadAuthedFile(endpoints.commentAttachment!(d.id, cm.id), cm.referenceFileName ?? 'image')}
                          className="mt-1 inline-flex cursor-pointer items-center gap-1 text-[10px] font-bold underline"
                          style={{ color: 'var(--brand-teal-ink)' }}
                        >
                          <DownloadSimple size={11} /> {cm.referenceFileName}
                        </button>
                      )}
                    </div>
                  ))}
                  {commentDesignId === d.id && allowComments && endpoints.addComment && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <input
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder={pickLang(lang, 'أضف تعليقاً على هذا الإصدار...', 'Add a comment on this version...', 'Ajouter un commentaire...')}
                        className="min-w-[160px] flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                      <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={(e) => setCommentFile(e.target.files?.[0] ?? null)} className="max-w-[140px] text-[10px]" />
                      <button
                        type="button"
                        disabled={!commentText.trim() || commentMutation.isPending}
                        onClick={() => commentMutation.mutate(d.id)}
                        className="btn-coral cursor-pointer rounded-lg px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
                      >
                        {pickLang(lang, 'إرسال', 'Send', 'Envoyer')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {/* Sandboxed HTML Preview */}
      {htmlPreview && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/70 p-4" onClick={() => setHtmlPreview(null)}>
          <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col overflow-hidden rounded-2xl" style={{ backgroundColor: 'var(--bg-surface-1)' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-4 py-2 text-xs font-bold" style={{ borderColor: 'var(--border-hairline)' }}>
              <span dir="ltr">{htmlPreview.name}</span>
              <button type="button" onClick={() => setHtmlPreview(null)} className="btn-surface cursor-pointer rounded-lg px-3 py-1">
                {pickLang(lang, 'إغلاق', 'Close', 'Fermer')}
              </button>
            </div>
            <iframe title={htmlPreview.name} srcDoc={htmlPreview.html} sandbox="allow-scripts" className="h-full w-full flex-1 bg-white" />
          </div>
        </div>
      )}

      {/* Reused 3D STL/OBJ/PLY + Image + PDF Lightbox */}
      {viewerDesign && (
        <Suspense fallback={null}>
          <StlViewerModal
            lang={lang}
            caseId={viewerDesign.caseId}
            customDownloadUrl={endpoints.download(viewerDesign.id)}
            allowDownload={allowDownloads}
            attachment={{
              id: viewerDesign.id,
              originalFileName: viewerDesign.fileName,
              extension: viewerDesign.extension ?? extOf(viewerDesign.fileName),
              contentType: viewerDesign.contentType ?? 'application/octet-stream',
            }}
            onClose={() => setViewerDesign(null)}
          />
        </Suspense>
      )}
    </div>
  )
}
