import { lazy, Suspense, useState } from 'react'
import { downloadAuthedFile } from '../../../api/client'
import { fmtBytes, fmtDate } from '../../../api/enums'
import { CloudArrowUp, CubeTransparent, DownloadSimple, Trash } from '../../../components/icons'
import type { Lang } from '../../../i18n/translations'
import { useCaseAttachments } from '../hooks/useCaseAttachments'
import type { CaseDetailDto } from '../types'

// The 3D viewer is heavy; it loads only when a file is previewed.
const StlViewerModal = lazy(async () => {
  const viewer = await import('../../../components/StlViewerModal')
  return { default: viewer.StlViewerModal }
})

const MODEL_EXTENSIONS = ['.stl', '.obj', '.ply']

type Attachment = CaseDetailDto['attachments'][number]

interface CaseAttachmentsPanelProps {
  lang: Lang
  detail: CaseDetailDto
  /** Technicians may add files but not remove them. */
  canDelete: boolean
  onNotify: (message: string) => void
}

/** The case files: upload (50 MB each), preview in 3D or as an image/PDF, download and remove. */
export function CaseAttachmentsPanel({ lang, detail, canDelete, onNotify }: CaseAttachmentsPanelProps) {
  const attachments = useCaseAttachments(detail.id, lang, onNotify)
  const [preview, setPreview] = useState<Attachment | null>(null)

  return (
    <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold">
            {lang === 'ar' ? `ملفات ومرفقات الحالة (${detail.attachments.length})` : `Case Files & 3D Scans (${detail.attachments.length})`}
          </p>
          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'الحد الأقصى لحجم الملف: 50 MB' : 'Maximum upload size: 50 MB per file'}
          </p>
        </div>
        <label className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold focus-within:ring-2 focus-within:ring-[var(--brand-teal)]">
          <CloudArrowUp size={15} style={{ color: 'var(--brand-teal-ink)' }} />
          {lang === 'ar' ? 'رفع ملف (حد أقصى 50MB)' : 'Upload File (Max 50MB)'}
          <input
            type="file"
            accept=".stl,.ply,.obj,.dcm,.png,.jpg,.jpeg,.webp,.pdf"
            className="sr-only"
            onChange={(e) => {
              const input = e.currentTarget
              const file = input.files?.[0]
              if (file) void attachments.upload(file)
              // Clear it so picking the same file again still uploads.
              input.value = ''
            }}
          />
        </label>
      </div>

      {detail.attachments.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          {lang === 'ar' ? 'لا توجد ملفات مرفوعة لهذه الحالة بعد.' : 'No files uploaded for this case yet.'}
        </p>
      ) : (
        <div className="space-y-2">
          {detail.attachments.map((att) => (
            <div key={att.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
              <div className="min-w-0">
                <bdi dir="ltr" className="font-mono-code block truncate font-bold">
                  {att.originalFileName}
                </bdi>
                <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                  {fmtBytes(att.sizeBytes)} · {att.uploadedByName} · {fmtDate(att.uploadedAtUtc)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setPreview(att)} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold">
                  <CubeTransparent size={13} style={{ color: 'var(--brand-teal-ink)' }} />
                  {previewLabel(att, lang)}
                </button>
                <button
                  aria-label="تحميل المرفق · Download attachment"
                  type="button"
                  onClick={() => void downloadAuthedFile(`/api/v1/cases/${detail.id}/attachments/${att.id}/download`, att.originalFileName)}
                  className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                >
                  <DownloadSimple size={13} />
                </button>
                {canDelete && (
                  <button
                    aria-label="حذف المرفق · Delete attachment"
                    type="button"
                    onClick={() => void attachments.remove(att.id)}
                    className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                    style={{ color: 'var(--accent-coral-ink)' }}
                  >
                    <Trash size={13} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {preview && (
        <Suspense fallback={null}>
          <StlViewerModal lang={lang} caseId={detail.id} attachment={preview} onClose={() => setPreview(null)} />
        </Suspense>
      )}
    </div>
  )
}

function previewLabel(att: Attachment, lang: Lang): string {
  const isModel = MODEL_EXTENSIONS.includes(att.extension.toLowerCase())
  if (lang === 'ar') return isModel ? 'معاينة 3D' : 'معاينة'
  return isModel ? '3D View' : 'Preview'
}
