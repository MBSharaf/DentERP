import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../../api/client'
import { fmtDate, pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import { useInvalidateCaseData } from './useInvalidateCaseData'

export type TryInAction = 'send' | 'return'

const todayIso = () => fmtDate(new Date().toISOString())
// The lab's calendar day, sent at midday UTC so no time zone moves it to another day.
const middayUtc = (day: string) => new Date(`${day}T12:00:00Z`).toISOString()
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Try-In error')

/** The try-in (بروفة) form of one case: send it to the clinic, then record its return. */
export function useCaseTryIn(caseId: string, lang: Lang, onNotify: (message: string) => void) {
  const invalidate = useInvalidateCaseData()
  const [action, setAction] = useState<TryInAction | null>(null)
  const [date, setDate] = useState(todayIso)
  const [notes, setNotes] = useState('')
  const [approved, setApproved] = useState(true)
  const [feedback, setFeedback] = useState('')

  const open = (next: TryInAction) => {
    setDate(todayIso())
    setNotes('')
    setFeedback('')
    setApproved(true)
    setAction(next)
  }

  const finish = (message: string) => {
    setAction(null)
    setNotes('')
    setFeedback('')
    invalidate()
    onNotify(message)
  }

  const send = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/cases/${caseId}/try-in/send`, {
        method: 'POST',
        body: JSON.stringify({ sentAtUtc: middayUtc(date), notes: notes.trim() || null }),
      }),
    onSuccess: () => finish(pickLang(lang, 'تم تسجيل خروج الحالة للبروفة (Try-In) ✓', 'Case sent for Try-In ✓')),
    onError: (err) => onNotify(errorText(err)),
  })

  const recordReturn = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/cases/${caseId}/try-in/return`, {
        method: 'POST',
        body: JSON.stringify({
          returnedAtUtc: middayUtc(date),
          approvedAfterTryIn: approved,
          doctorFeedback: feedback.trim() || null,
          notes: notes.trim() || null,
        }),
      }),
    onSuccess: () => finish(pickLang(lang, 'تم تسجيل رجوع البروفة للمعمل ✓', 'Try-In return recorded ✓')),
    onError: (err) => onNotify(errorText(err)),
  })

  return {
    action,
    open,
    cancel: () => setAction(null),
    form: { date, setDate, notes, setNotes, approved, setApproved, feedback, setFeedback },
    send,
    recordReturn,
  }
}
