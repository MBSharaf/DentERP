import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../api/client'
import { fmtMoney, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Modal } from '../ui/Modal'

const MAX_REASON = 300

/**
 * Reversing a wrong expense instead of deleting it: the expense stays listed as reversed and a
 * journal entry dated today puts the money back, so closed days and periods are never rewritten.
 */
export function ReverseExpenseDialog({
  lang,
  expense,
  onClose,
  onDone,
}: {
  lang: Lang
  expense: { id: string; description: string; vendorName: string; amount: number }
  onClose: () => void
  onDone: () => void
}) {
  const [reason, setReason] = useState('')
  const mutation = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/expenses/${expense.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() || null }),
      }),
    onSuccess: onDone,
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })

  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={pickLang(lang, 'إلغاء المصروف بقيد عكسي', 'Reverse this expense', 'Contrepasser la dépense')}
      description={pickLang(
        lang,
        `${expense.vendorName} · ${fmtMoney(expense.amount, lang)}. المصروف هيفضل ظاهر ومكتوب عليه "ملغي"، والفلوس هترجع للحساب بقيد بتاريخ النهارده.`,
        `${expense.vendorName} · ${fmtMoney(expense.amount, lang)}. It stays listed as reversed, and an entry dated today puts the money back.`,
        `${expense.vendorName} · ${fmtMoney(expense.amount, lang)}.`,
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={mutation.isPending}>
            {pickLang(lang, 'رجوع', 'Back', 'Retour')}
          </Button>
          <Button variant="danger" loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {pickLang(lang, 'ألغي المصروف', 'Reverse expense', 'Contrepasser')}
          </Button>
        </div>
      }
    >
      <Field
        label={pickLang(lang, 'السبب', 'Reason', 'Motif')}
        hint={pickLang(lang, 'اختياري، بس بيفيد لما حد يراجع بعدين.', 'Optional, but helps whoever reviews later.', 'Facultatif.')}
        error={mutation.error instanceof Error ? mutation.error.message : undefined}
      >
        <input
          value={reason}
          maxLength={MAX_REASON}
          onChange={(e) => setReason(e.target.value)}
          placeholder={pickLang(lang, 'مثلاً: اتسجل مرتين', 'e.g. entered twice', 'ex. saisi deux fois')}
          className="h-10 w-full rounded-xl border px-3 text-sm"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
        />
      </Field>
    </Modal>
  )
}
