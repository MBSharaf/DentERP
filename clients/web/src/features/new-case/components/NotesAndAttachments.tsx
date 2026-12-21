import { useId } from 'react'
import { CloudArrowUp, X } from '../../../components/icons'
import { ToothShadeDiagramCanvas } from '../../../components/ToothShadeDiagramCanvas'
import { translations, type Lang } from '../../../i18n/translations'
import { FIELD_CLASS, LABEL_CLASS, LABEL_STYLE, PANEL_STYLE, SOLID_CONTROL_STYLE } from './formStyles'

const ACCEPTED_FILES = '.stl,.ply,.obj,.dcm,.png,.jpg,.jpeg,.webp,.pdf'

interface NotesAndAttachmentsProps {
  lang: Lang
  notes: string
  onNotesChange: (value: string) => void
  diagramResetKey: number
  onDiagramChange: (image: string | null, notesJson: string) => void
  stagedFiles: File[]
  onFilesPicked: (files: FileList | null) => void
  onRemoveFile: (file: File) => void
}

const fileKey = (file: File) => `${file.name}-${file.size}-${file.lastModified}`

/** Technical notes, the shade sketch, and files staged to upload once the case is saved. */
export function NotesAndAttachments(props: NotesAndAttachmentsProps) {
  const t = translations[props.lang]
  const notesId = useId()

  return (
    <div className="space-y-3 rounded-2xl border p-3.5 sm:p-4" style={PANEL_STYLE}>
      <div>
        <label htmlFor={notesId} className={LABEL_CLASS} style={LABEL_STYLE}>
          {t.notesLabel}
        </label>
        <textarea
          id={notesId}
          rows={2}
          value={props.notes}
          onChange={(e) => props.onNotesChange(e.target.value)}
          placeholder={t.notesPlaceholder}
          className={`resize-none ${FIELD_CLASS}`}
          style={SOLID_CONTROL_STYLE}
        />
      </div>

      <ToothShadeDiagramCanvas key={props.diagramResetKey} lang={props.lang} onChange={props.onDiagramChange} />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <label className="btn-surface inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold focus-within:ring-2 focus-within:ring-[var(--brand-teal)]">
          <CloudArrowUp size={18} style={{ color: 'var(--brand-teal-ink)' }} />
          {t.attachBtn}
          <input
            type="file"
            multiple
            accept={ACCEPTED_FILES}
            className="sr-only"
            onChange={(e) => {
              const input = e.currentTarget
              props.onFilesPicked(input.files)
              input.value = ''
            }}
          />
        </label>
        <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          {t.attachHint}
        </span>
      </div>

      {props.stagedFiles.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {props.stagedFiles.map((file) => (
            <li
              key={fileKey(file)}
              className="inline-flex items-center gap-2 rounded-xl border px-3 py-1 text-xs font-semibold"
              style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'transparent', color: 'var(--brand-teal-ink)' }}
            >
              <bdi dir="ltr" className="font-mono-code">
                {file.name}
              </bdi>
              <button
                type="button"
                aria-label={props.lang === 'ar' ? `إزالة الملف ${file.name}` : `Remove file ${file.name}`}
                onClick={() => props.onRemoveFile(file)}
                className="cursor-pointer rounded-full p-0.5 opacity-70 hover:bg-black/10 hover:opacity-100"
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
