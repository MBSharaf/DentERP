import { fmtDate, pickLang } from '../../../api/enums'
import { ArrowCounterClockwise, Truck } from '../../../components/icons'
import { Button } from '../../../components/ui/Button'
import type { Lang } from '../../../i18n/translations'
import { useCaseTryIn } from '../hooks/useCaseTryIn'
import type { CaseDetailDto } from '../types'

const TRY_IN_OUT = 1
const TRY_IN_APPROVED = 3

interface CaseTryInPanelProps {
  lang: Lang
  detail: CaseDetailDto
  onNotify: (message: string) => void
}

function tryInStatusText(detail: CaseDetailDto, lang: Lang): string {
  if (!detail.hasTryIn) return pickLang(lang, 'لم تخرج الحالة للبروفة بعد.', 'Case has not been sent for Try-In.')
  if (detail.tryInStatus === TRY_IN_OUT) {
    const attempt = detail.tryInCount || 1
    return pickLang(lang, `خرجت بروفة #${attempt} — عند الدكتور حالياً`, `Try-In #${attempt} — Out at clinic`)
  }
  if (detail.tryInStatus === TRY_IN_APPROVED) return pickLang(lang, 'معتمدة بعد البروفة ورجعت للتقفيل النهائي ✓', 'Approved after Try-In ✓')
  return pickLang(lang, 'رجعت للمعمل من البروفة', 'Returned to lab from Try-In')
}

/** Sending a case to the clinic for a try-in, recording its return, and the history of try-ins. */
export function CaseTryInPanel({ lang, detail, onNotify }: CaseTryInPanelProps) {
  const tryIn = useCaseTryIn(detail.id, lang, onNotify)
  const { form } = tryIn
  const isOut = detail.tryInStatus === TRY_IN_OUT

  return (
    <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold">{pickLang(lang, 'متابعة البروفة (Try-In)', 'Try-In Tracking', 'Suivi Essayage (Try-In)')}</p>
          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {tryInStatusText(detail, lang)}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {isOut ? (
            <button
              type="button"
              onClick={() => tryIn.open('return')}
              className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
            >
              <ArrowCounterClockwise size={13} />
              {pickLang(lang, 'تسجيل رجوع للمعمل', 'Record Return')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => tryIn.open('send')}
              className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
              style={{ color: 'var(--accent-coral-ink)' }}
            >
              <Truck size={13} />
              {pickLang(lang, 'خروج للبروفة (Try-In)', 'Send for Try-In')}
            </button>
          )}
        </div>
      </div>

      {detail.hasTryIn && (
        <div className="grid grid-cols-2 gap-2 rounded-xl border p-2.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
          <div>
            <span className="block text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'تاريخ خروج البروفة', 'Try-In Sent Date')}</span>
            <span className="font-num font-bold">{detail.tryInSentAtUtc ? fmtDate(detail.tryInSentAtUtc) : '—'}</span>
          </div>
          <div>
            <span className="block text-[10px]" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'تاريخ الرجوع للمعمل', 'Returned to Lab')}</span>
            <span className="font-num font-bold" style={{ color: detail.tryInReturnedAtUtc ? 'var(--brand-teal-ink)' : 'var(--accent-coral-ink)' }}>
              {detail.tryInReturnedAtUtc ? fmtDate(detail.tryInReturnedAtUtc) : pickLang(lang, 'لم ترجع بعد', 'Pending')}
            </span>
          </div>
        </div>
      )}

      {tryIn.action === 'send' && (
        <div className="space-y-2 rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--brand-teal)' }}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold">{pickLang(lang, 'تاريخ الخروج', 'Send Date')}</span>
              <input type="date" dir="ltr" value={form.date} onChange={(e) => form.setDate(e.target.value)} className="ui-control font-num w-full" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold">{pickLang(lang, 'ملاحظات البروفة', 'Notes')}</span>
              <input value={form.notes} onChange={(e) => form.setNotes(e.target.value)} placeholder={pickLang(lang, 'بروفة كوبينج / بسكويت...', 'Biscuit try-in...')} className="ui-control w-full" />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={tryIn.cancel}>{pickLang(lang, 'إلغاء', 'Cancel')}</Button>
            <Button variant="primary" loading={tryIn.send.isPending} onClick={() => tryIn.send.mutate()}>
              {pickLang(lang, 'تأكيد الخروج', 'Confirm Send')}
            </Button>
          </div>
        </div>
      )}

      {tryIn.action === 'return' && (
        <div className="space-y-2 rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--brand-teal)' }}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold">{pickLang(lang, 'تاريخ الرجوع للمعمل', 'Return Date')}</span>
              <input type="date" dir="ltr" value={form.date} onChange={(e) => form.setDate(e.target.value)} className="ui-control font-num w-full" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold">{pickLang(lang, 'ملاحظات الدكتور', 'Doctor Feedback')}</span>
              <input value={form.feedback} onChange={(e) => form.setFeedback(e.target.value)} placeholder={pickLang(lang, 'تعديل إطباق / موافقة...', 'Adjust occlusion / approved...')} className="ui-control w-full" />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[11px] font-bold">
            <input type="checkbox" checked={form.approved} onChange={(e) => form.setApproved(e.target.checked)} />
            <span>{pickLang(lang, 'معتمدة من الدكتور بعد البروفة', 'Approved by doctor after Try-In')}</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button onClick={tryIn.cancel}>{pickLang(lang, 'إلغاء', 'Cancel')}</Button>
            <Button variant="primary" loading={tryIn.recordReturn.isPending} onClick={() => tryIn.recordReturn.mutate()}>
              {pickLang(lang, 'حفظ الرجوع', 'Save Return')}
            </Button>
          </div>
        </div>
      )}

      {detail.tryInLogs && detail.tryInLogs.length > 0 && (
        <div className="space-y-1">
          {detail.tryInLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}>
              <span className="font-bold">
                #{log.attemptNumber} · {pickLang(lang, 'خروج', 'Out')}: {fmtDate(log.sentAtUtc)}
              </span>
              <span>
                {log.returnedAtUtc ? `${pickLang(lang, 'رجوع', 'Return')}: ${fmtDate(log.returnedAtUtc)}` : pickLang(lang, 'عند الدكتور', 'Out')}
                {log.doctorFeedback ? ` — ${log.doctorFeedback}` : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
