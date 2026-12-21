import { pickLang } from '../../../api/enums'
import { Printer, Receipt } from '../../../components/icons'
import { translations, type Lang } from '../../../i18n/translations'
import type { PrintJob, StatusMessage } from '../types'

interface SubmitBarProps {
  lang: Lang
  isSaving: boolean
  status: StatusMessage | null
  /** The print tab is opened here, inside the click, so the browser does not block it. */
  onSaveAndPrint: (kind: PrintJob['kind']) => void
}

/** Save, save + bench ticket, or save + doctor receipt; then the outcome of the last action. */
export function SubmitBar({ lang, isSaving, status, onSaveAndPrint }: SubmitBarProps) {
  const t = translations[lang]
  const savingLabel = lang === 'ar' ? 'جاري الحفظ...' : 'Saving...'

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button type="submit" disabled={isSaving} className="btn-coral flex-1 cursor-pointer rounded-2xl px-5 py-3 text-sm font-bold disabled:opacity-60">
          {isSaving ? savingLabel : t.submitCaseBtn}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => onSaveAndPrint('ticket')}
          className="btn-surface inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold disabled:opacity-60"
          style={{ color: 'var(--brand-teal-ink)' }}
        >
          <Printer size={16} />
          {t.submitPrintBtn}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => onSaveAndPrint('receipt')}
          className="btn-surface inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold disabled:opacity-60"
        >
          <Receipt size={16} />
          {pickLang(lang, 'حفظ وطباعة الإيصال (للدكتور)', 'Save & Print Receipt', 'Enregistrer & Reçu')}
        </button>
      </div>

      {status && (
        <div
          role={status.kind === 'err' ? 'alert' : 'status'}
          className="rounded-xl px-4 py-2.5 text-xs font-semibold"
          style={{
            backgroundColor: status.kind === 'ok' ? 'var(--semantic-success-bg)' : 'var(--bg-coral-tint)',
            color: status.kind === 'ok' ? 'var(--semantic-success)' : 'var(--accent-coral-ink)',
          }}
        >
          {status.text}
        </div>
      )}
    </>
  )
}
