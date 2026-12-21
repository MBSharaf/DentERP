import { authedFetch, authedJson } from '../../../api/client'
import { AttachmentCategory, MAX_UPLOAD_BYTES } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import { useInvalidateCaseData } from './useInvalidateCaseData'

const SCAN_EXTENSIONS = ['.stl', '.ply', '.obj', '.dcm']

/** Scans go to intraoral scans, PDFs to prescriptions, everything else to clinical photos. */
function categoryFor(fileName: string): number {
  const lower = fileName.toLowerCase()
  if (SCAN_EXTENSIONS.some((ext) => lower.endsWith(ext))) return AttachmentCategory.IntraoralScan
  if (lower.endsWith('.pdf')) return AttachmentCategory.RxPrescription
  return AttachmentCategory.ClinicalPhoto
}

/** Upload and remove the files of one case (50 MB per file, checked before sending). */
export function useCaseAttachments(caseId: string, lang: Lang, onNotify: (message: string) => void) {
  const invalidate = useInvalidateCaseData()

  const upload = async (file: File) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      onNotify(lang === 'ar' ? `الملف "${file.name}" يتجاوز الحد الأقصى المسموح به (50 MB).` : `File "${file.name}" exceeds the strict 50 MB upload limit.`)
      return
    }
    const form = new FormData()
    form.append('file', file)
    form.append('category', String(categoryFor(file.name)))
    const res = await authedFetch(`/api/v1/cases/${caseId}/attachments`, { method: 'POST', body: form })
    if (!res.ok) {
      onNotify(lang === 'ar' ? 'فشل رفع الملف — تحقق من النوع والحجم (حد أقصى 50MB).' : 'Upload failed — check type and 50MB limit.')
      return
    }
    invalidate()
    onNotify(lang === 'ar' ? `تم رفع الملف ${file.name}` : `Uploaded ${file.name}`)
  }

  const remove = async (attachmentId: string) => {
    try {
      await authedJson(`/api/v1/cases/${caseId}/attachments/${attachmentId}`, { method: 'DELETE' })
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed')
      return
    }
    invalidate()
    onNotify(lang === 'ar' ? 'تم حذف المرفق.' : 'Attachment removed.')
  }

  return { upload, remove }
}
