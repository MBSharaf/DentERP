import { fmtMoney, pickLang } from '../../../api/enums'
import { FloppyDisk, PencilSimple } from '../../../components/icons'
import { ToothShadeDiagramCanvas } from '../../../components/ToothShadeDiagramCanvas'
import type { Lang } from '../../../i18n/translations'
import { parseShadeDiagramJson } from '../../../lib/shadeDiagram'
import { useShadeDiagramEditor } from '../hooks/useShadeDiagramEditor'
import { odontogramNotes } from '../odontogramSummary'
import type { CaseDetailDto } from '../types'

interface CaseItemsAndNotesProps {
  lang: Lang
  detail: CaseDetailDto
  canSeePrices: boolean
  financeLocked: boolean
  onNotify: (message: string) => void
}

/** The restorations with their teeth, then the technical notes and the shade sketch (editable). */
export function CaseItemsAndNotes({ lang, detail, canSeePrices, financeLocked, onNotify }: CaseItemsAndNotesProps) {
  const editor = useShadeDiagramEditor(detail, lang, onNotify)
  const hasNotesOrSketch = Boolean(detail.shadeDiagramImageBase64 || detail.notes)

  return (
    <div className="rounded-2xl border p-4 space-y-2.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
      <p className="text-xs font-bold">{lang === 'ar' ? 'التركيبات والأسنان (FDI)' : 'Restorations & FDI Teeth'}</p>
      {detail.items.map((item) => (
        <CaseItemRow key={item.id} lang={lang} item={item} caseItems={detail.items} canSeePrices={canSeePrices} financeLocked={financeLocked} />
      ))}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
        <p className="text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
          {lang === 'ar' ? 'الملاحظات الفنية ومخطط السنة السنترال' : 'Technical Notes & Central Incisor Diagram'}
        </p>
        {editor.isEditing ? (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={editor.cancel} className="btn-surface cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-semibold">
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={editor.save.isPending}
              onClick={() => editor.save.mutate()}
              className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1 text-[11px] font-bold disabled:opacity-50"
            >
              <FloppyDisk size={13} />
              {editor.save.isPending ? pickLang(lang, 'جاري الحفظ...', 'Saving...') : pickLang(lang, 'حفظ التعديلات', 'Save Changes')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={editor.startEditing}
            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold"
            style={{ color: 'var(--brand-teal-ink)' }}
          >
            <PencilSimple size={13} />
            {hasNotesOrSketch
              ? pickLang(lang, 'تعديل المخطط والملاحظات', 'Edit Diagram & Notes')
              : pickLang(lang, '+ إضافة ملاحظات ومخطط لون', '+ Add Shade Diagram & Notes')}
          </button>
        )}
      </div>

      {editor.isEditing ? (
        <div className="space-y-2.5 pt-1">
          <textarea
            rows={2}
            value={editor.notes}
            onChange={(e) => editor.setNotes(e.target.value)}
            placeholder={lang === 'ar' ? 'اكتب الملاحظات الفنية للمعمل هنا...' : 'Write technical notes here...'}
            aria-label={pickLang(lang, 'الملاحظات الفنية', 'Technical notes', 'Notes techniques')}
            className="w-full rounded-xl border px-3 py-2 text-xs focus:border-[var(--brand-teal)]"
            style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
          />
          <ToothShadeDiagramCanvas key={`edit-${detail.id}`} lang={lang} initialNotesJson={detail.shadeDiagramNotesJson} onChange={editor.handleSketchChange} />
        </div>
      ) : (
        <SavedNotesAndSketch lang={lang} detail={detail} />
      )}
    </div>
  )
}

const NOTE_STYLES = {
  teal: { backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' },
  coral: { backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' },
} as const

interface CaseItemRowProps {
  lang: Lang
  item: CaseDetailDto['items'][number]
  caseItems: CaseDetailDto['items']
  canSeePrices: boolean
  financeLocked: boolean
}

function CaseItemRow({ lang, item, caseItems, canSeePrices, financeLocked }: CaseItemRowProps) {
  const chartNotes = odontogramNotes(item, caseItems, lang)
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
      <div>
        <p className="font-bold">{lang === 'ar' ? item.serviceNameAr : item.serviceNameEn}</p>
        <p className="font-mono-code text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          FDI: {item.toothNumbersCsv} · {item.unitCount}u · Shade {item.shade}
        </p>
        {item.shadeNotes && (
          <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
            {pickLang(lang, 'ألوان خاصة', 'Shade notes', 'Teintes')}: <bdi>{item.shadeNotes}</bdi>
          </p>
        )}
        {chartNotes.length > 0 && (
          <ul className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            {chartNotes.map((note) => (
              <li key={note.text} className="rounded-md px-2 py-0.5" style={NOTE_STYLES[note.tone]}>
                {note.text}
              </li>
            ))}
          </ul>
        )}
      </div>
      {canSeePrices && (
        <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{item.lineTotal != null ? fmtMoney(item.lineTotal, lang) : '—'}</p>
      )}
    </div>
  )
}

function SavedNotesAndSketch({ lang, detail }: { lang: Lang; detail: CaseDetailDto }) {
  const pins = parseShadeDiagramJson(detail.shadeDiagramNotesJson).pins
  const image = detail.shadeDiagramImageBase64
  return (
    <>
      {detail.notes ? (
        <p className="rounded-xl border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}>
          {detail.notes}
        </p>
      ) : (
        <p className="text-[11px] italic" style={{ color: 'var(--ink-muted)' }}>
          {lang === 'ar' ? 'لا توجد ملاحظات مكتوبة — اضغط «إضافة ملاحظات ومخطط لون» للكتابة.' : 'No notes yet.'}
        </p>
      )}
      {pins.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {pins.map((p) => (
            <span key={p.id} className="rounded-lg border px-2 py-0.5 text-[10px] font-bold" style={{ borderColor: p.color, color: p.color, backgroundColor: 'var(--bg-surface-solid)' }}>
              {p.text}
            </span>
          ))}
        </div>
      )}
      {image && (
        <div className="pt-1">
          <img
            src={image.startsWith('data:') ? image : `data:image/png;base64,${image}`}
            alt="Central Incisor Shade Diagram"
            loading="lazy"
            decoding="async"
            className="max-h-56 w-auto rounded-xl border bg-white p-2 shadow-sm"
            style={{ borderColor: 'var(--border-hairline)' }}
          />
        </div>
      )}
    </>
  )
}
