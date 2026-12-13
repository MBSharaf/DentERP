import { useState } from 'react'
import { authedJson, downloadAuthedFile, IS_DEMO_PREVIEW } from '../api/client'
import { pickLang } from '../api/enums'
import { CheckCircle, FileXls, ShieldCheck, WarningCircle } from '../components/icons'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import type { Lang } from '../i18n/translations'

interface BackgroundJobDto {
  id: string
  status: number // 0 Queued, 1 Running, 2 Completed, 3 Failed
  progressPercent: number
  resultFileName?: string | null
  errorMessage?: string | null
}

const JOB_POLL_MS = 1000
/** A workbook for a very large lab can take a few minutes; stop waiting after ten. */
const JOB_MAX_WAIT_MS = 10 * 60 * 1000
const FALLBACK_FILE_NAME = 'denttag-lab.xlsx'

const SHEETS: { ar: string; en: string; fr: string }[] = [
  { ar: 'بيانات المعمل', en: 'Lab profile', fr: 'Profil du laboratoire' },
  { ar: 'كل الحالات بالتواريخ والدكتور والعيادة والمبالغ', en: 'Every case with dates, doctor, clinic and amounts', fr: 'Tous les cas avec dates, dentiste, cabinet et montants' },
  { ar: 'بنود كل حالة: الخدمة والأسنان واللون والسعر', en: 'Each case line: service, teeth, shade and price', fr: 'Lignes de chaque cas : service, dents, teinte, prix' },
  { ar: 'الدكاترة والعيادات وأرصدة أول المدة', en: 'Doctors, clinics and opening balances', fr: 'Dentistes, cabinets et soldes d’ouverture' },
]

/** Lab owner only: one formatted Excel workbook with the whole lab (profile, cases, case lines, doctors). */
export function DataTransferView({ lang }: { lang: Lang }) {
  const [progress, setProgress] = useState<number | null>(null)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const waitForJob = async (job: BackgroundJobDto): Promise<BackgroundJobDto> => {
    const deadline = Date.now() + JOB_MAX_WAIT_MS
    let current = job
    while ((current.status === 0 || current.status === 1) && Date.now() < deadline) {
      await new Promise((r) => window.setTimeout(r, JOB_POLL_MS))
      current = await authedJson<BackgroundJobDto>(`/api/v1/jobs/${job.id}`)
      setProgress(current.progressPercent)
    }
    return current
  }

  const download = async () => {
    setError(null)
    setDone(false)
    setProgress(0)
    try {
      if (IS_DEMO_PREVIEW) {
        await downloadAuthedFile('/api/v1/data-transfer/lab-workbook', FALLBACK_FILE_NAME)
      } else {
        const queued = await authedJson<BackgroundJobDto>('/api/v1/data-transfer/lab-workbook/jobs', { method: 'POST' })
        const finished = await waitForJob(queued)
        if (finished.status === 3) throw new Error(finished.errorMessage ?? '')
        if (finished.status !== 2) {
          throw new Error(pickLang(lang, 'الملف لسه بيتجهز. جرّب تاني بعد شوية.', 'The file is still being prepared. Try again shortly.', 'Le fichier est encore en préparation. Réessayez plus tard.'))
        }
        await downloadAuthedFile(`/api/v1/jobs/${finished.id}/download`, finished.resultFileName ?? FALLBACK_FILE_NAME)
      }
      setDone(true)
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : pickLang(lang, 'تعذر تجهيز الملف. حاول مرة أخرى.', 'Could not prepare the file. Please try again.', 'Impossible de préparer le fichier. Réessayez.'),
      )
    } finally {
      setProgress(null)
    }
  }

  const busy = progress !== null

  return (
    <Card className="mx-auto max-w-2xl">
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-tint text-teal-ink">
            <FileXls size={22} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-ink">
              {pickLang(lang, 'تحميل بيانات المعمل كاملة', 'Download all lab data', 'Télécharger toutes les données')}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              {pickLang(
                lang,
                'ملف Excel واحد منظم فيه كل بيانات المعمل، جاهز للطباعة أو الأرشفة.',
                'One organised Excel file with all of your lab data, ready to print or archive.',
                'Un seul fichier Excel organisé avec toutes les données du laboratoire.',
              )}
            </p>
          </div>
        </div>

        <ul className="space-y-2 rounded-xl border border-hairline p-4 text-sm text-ink-secondary">
          {SHEETS.map((s) => (
            <li key={s.en} className="flex items-start gap-2">
              <CheckCircle size={15} className="mt-0.5 shrink-0 text-teal-ink" />
              <span>{pickLang(lang, s.ar, s.en, s.fr)}</span>
            </li>
          ))}
        </ul>

        <p className="flex items-start gap-2 text-xs text-ink-muted">
          <ShieldCheck size={15} className="mt-0.5 shrink-0" />
          {pickLang(
            lang,
            'متاح لصاحب المعمل فقط. الملف مفيهوش كلمات سر ولا روابط دخول، وفيه بيانات معملك بس.',
            'Lab owner only. The file holds no passwords or access links, and only your lab’s data.',
            'Réservé au propriétaire. Aucun mot de passe ni lien d’accès, uniquement vos données.',
          )}
        </p>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-coral-tint p-3 text-sm text-coral-ink">
            <WarningCircle size={16} className="mt-0.5 shrink-0" />
            {error}
          </p>
        )}
        {done && !error && (
          <p role="status" className="text-sm font-medium text-success">
            {pickLang(lang, 'تم تحميل الملف.', 'File downloaded.', 'Fichier téléchargé.')}
          </p>
        )}

        <Button icon={FileXls} loading={busy} onClick={() => void download()} className="w-full sm:w-auto">
          {busy && progress
            ? pickLang(lang, `جاري التجهيز… ${progress}%`, `Preparing… ${progress}%`, `Préparation… ${progress}%`)
            : pickLang(lang, 'تحميل ملف Excel', 'Download Excel file', 'Télécharger le fichier Excel')}
        </Button>
      </div>
    </Card>
  )
}
