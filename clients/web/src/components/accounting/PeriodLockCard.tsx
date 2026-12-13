import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../api/client'
import { fmtDate, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { ArrowCounterClockwise, LockKey } from '../icons'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Field } from '../ui/Field'
import { Modal } from '../ui/Modal'

interface PeriodLock {
  lockedThrough?: string | null
  lockedAtUtc?: string | null
  lockedByName?: string | null
}

const ISO_DAY_LENGTH = 10
const DAY_MS = 86_400_000

/** Yesterday on the lab's (Cairo) calendar: the latest day that can be locked. */
function cairoYesterday(): string {
  const cairoToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
  return new Date(Date.parse(`${cairoToday}T00:00:00Z`) - DAY_MS).toISOString().slice(0, ISO_DAY_LENGTH)
}

/**
 * Closing the books through a day: nothing can be posted on or before it, so reports already sent
 * stay true. Corrections after that go in as reversals dated today. Only the owner changes the lock.
 */
export function PeriodLockCard({ lang, isOwner, onToast }: { lang: Lang; isOwner: boolean; onToast: (m: string) => void }) {
  const queryClient = useQueryClient()
  const [maxDay] = useState(cairoYesterday)
  const [day, setDay] = useState(maxDay)
  const [confirm, setConfirm] = useState<'lock' | 'reopen' | null>(null)

  const query = useQuery({
    queryKey: ['period-lock'],
    queryFn: () => authedJson<PeriodLock>('/api/v1/accounting/period-lock'),
  })
  const lockedThrough = query.data?.lockedThrough ?? null

  const mutation = useMutation({
    mutationFn: (lockedThroughDay: string | null) =>
      authedJson<PeriodLock>('/api/v1/accounting/period-lock', {
        method: 'PUT',
        body: JSON.stringify({ lockedThrough: lockedThroughDay }),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['period-lock'], res)
      void queryClient.invalidateQueries({ queryKey: ['lab-audit'] })
      setConfirm(null)
      onToast(
        res.lockedThrough
          ? pickLang(lang, `الدفاتر اتقفلت لحد ${res.lockedThrough}.`, `Books locked through ${res.lockedThrough}.`, `Livres clôturés jusqu'au ${res.lockedThrough}.`)
          : pickLang(lang, 'الدفاتر اتفتحت تاني.', 'Books reopened.', 'Livres rouverts.'),
      )
    },
    onError: (e) => onToast(e instanceof Error ? e.message : 'Error'),
  })

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <LockKey size={16} aria-hidden />
            {pickLang(lang, 'قفل الفترة', 'Period lock', 'Clôture de période')}
          </h3>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            {lockedThrough
              ? pickLang(
                  lang,
                  `الدفاتر مقفولة لحد ${lockedThrough}. مفيش قيد يتسجل بتاريخ اليوم ده أو قبله، وأي تصحيح بيتعمل بقيد عكسي بتاريخ النهارده.`,
                  `The books are locked through ${lockedThrough}. Nothing can be dated on or before it; corrections go in as reversals dated today.`,
                  `Livres clôturés jusqu'au ${lockedThrough}.`,
                )
              : pickLang(
                  lang,
                  'مفيش فترة مقفولة. لما تخلص حسابات شهر وتبعت التقارير، اقفله عشان محدش يعدل فيه بالغلط.',
                  'Nothing is locked. Once a month is settled and reported, lock it so no one changes it by mistake.',
                  "Aucune période n'est clôturée.",
                )}
          </p>
          {lockedThrough && query.data?.lockedByName && (
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'قفلها', 'Locked by', 'Par')} {query.data.lockedByName} · {fmtDate(query.data.lockedAtUtc, lang)}
            </p>
          )}
        </div>

        {isOwner && (
          <div className="flex flex-wrap items-end gap-2">
            <Field label={pickLang(lang, 'اقفل لحد يوم', 'Lock through', "Clôturer jusqu'au")}>
              <input
                type="date"
                value={day}
                max={maxDay}
                onChange={(e) => setDay(e.target.value)}
                className="h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
              />
            </Field>
            <Button variant="primary" icon={LockKey} disabled={!day || day > maxDay} onClick={() => setConfirm('lock')}>
              {pickLang(lang, 'اقفل', 'Lock', 'Clôturer')}
            </Button>
            {lockedThrough && (
              <Button icon={ArrowCounterClockwise} onClick={() => setConfirm('reopen')}>
                {pickLang(lang, 'افتح الدفاتر', 'Reopen', 'Rouvrir')}
              </Button>
            )}
          </div>
        )}
      </div>

      {confirm && (
        <Modal
          open
          size="sm"
          onClose={() => setConfirm(null)}
          dismissible={!mutation.isPending}
          title={
            confirm === 'lock'
              ? pickLang(lang, `تقفل الدفاتر لحد ${day}؟`, `Lock the books through ${day}?`, `Clôturer jusqu'au ${day} ?`)
              : pickLang(lang, 'تفتح الدفاتر تاني؟', 'Reopen the books?', 'Rouvrir les livres ?')
          }
          footer={
            <div className="flex justify-end gap-2">
              <Button onClick={() => setConfirm(null)} disabled={mutation.isPending}>
                {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
              </Button>
              <Button
                variant={confirm === 'lock' ? 'primary' : 'danger'}
                loading={mutation.isPending}
                onClick={() => mutation.mutate(confirm === 'lock' ? day : null)}
              >
                {confirm === 'lock' ? pickLang(lang, 'اقفل', 'Lock', 'Clôturer') : pickLang(lang, 'افتح', 'Reopen', 'Rouvrir')}
              </Button>
            </div>
          }
        >
          <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
            {confirm === 'lock'
              ? pickLang(
                  lang,
                  'محدش هيقدر يسجل أو يعدل حاجة بتاريخ في الفترة دي. تقدر تفتحها بعدين لو احتجت.',
                  'No one will be able to post or change anything dated in this period. You can reopen it later.',
                  'Plus aucune écriture datée dans cette période.',
                )
              : pickLang(
                  lang,
                  'الفترات القديمة هتبقى مفتوحة للتعديل تاني. التغيير ده بيتسجل في سجل التعديلات.',
                  'Past periods will be open to changes again. This is recorded in the audit log.',
                  'Les périodes passées redeviennent modifiables.',
                )}
          </p>
        </Modal>
      )}
    </Card>
  )
}
