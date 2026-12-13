import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../api/client'
import { fmtMoney, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Modal } from '../ui/Modal'

/** Matches the server's ChequeStatus enum. */
const ChequeStatus = { Pending: 1, Cleared: 2, Bounced: 3 } as const

interface Cheque {
  id: string
  receiptNumber: string
  doctorNameAr: string
  doctorNameEn: string
  amount: number
  referenceNumber?: string | null
  chequeDueDate?: string | null
  chequeBankName?: string | null
  chequeStatus: number
  isReversed: boolean
}

type Action = { cheque: Cheque; kind: 'clear' | 'bounce' }

/** Post-dated cheques from doctors waiting for their due date, with clear and bounce actions. */
export function ChequesPanel({ lang, blur, onToast }: { lang: Lang; blur?: boolean; onToast: (m: string) => void }) {
  const [todayIso] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }))
  const [action, setAction] = useState<Action | null>(null)
  const query = useQuery({
    queryKey: ['cheques', ChequeStatus.Pending],
    queryFn: () => authedJson<{ items: Cheque[]; totalCount: number }>(`/api/v1/payments/cheques?status=${ChequeStatus.Pending}&pageSize=100`),
  })
  const items = query.data?.items ?? []
  const total = items.reduce((s, c) => s + c.amount, 0)
  const overdue = items.filter((c) => c.chequeDueDate && c.chequeDueDate <= todayIso).length

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3" style={{ borderColor: 'var(--border-hairline)' }}>
        <div>
          <h3 className="font-display text-sm font-bold">{pickLang(lang, 'شيكات تحت التحصيل', 'Cheques under collection', 'Chèques à l’encaissement')}</h3>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'الشيكات الآجلة من الدكاترة، الأقرب استحقاقاً الأول.', 'Post-dated cheques from doctors, soonest due first.', 'Chèques postdatés, les plus proches d’abord.')}
          </p>
        </div>
        {items.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            {overdue > 0 && <Badge tone="warning">{pickLang(lang, `${overdue} جاهز للإيداع`, `${overdue} ready to deposit`, `${overdue} à déposer`)}</Badge>}
            <span className={`font-num font-bold ${blur ? 'finance-blur' : ''}`}>{fmtMoney(total, lang)}</span>
          </div>
        )}
      </div>
      {query.isError && (
        <p className="px-4 py-5 text-center text-xs" role="alert">
          {pickLang(lang, 'مقدرناش نجيب الشيكات. جرّب تاني.', 'Could not load the cheques.', 'Chargement impossible.')}
        </p>
      )}
      {query.data && items.length === 0 && (
        <p className="px-4 py-5 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(lang, 'مفيش شيكات مستنية. اختار "شيك" وحط تاريخ استحقاق وانت بتسجل التحصيل.', 'No cheques waiting. Choose “Cheque” and add a due date when recording a payment.', 'Aucun chèque en attente.')}
        </p>
      )}
      {items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-2.5 text-start">{pickLang(lang, 'الاستحقاق', 'Due', 'Échéance')}</th>
                <th className="px-4 py-2.5 text-start">{pickLang(lang, 'الدكتور', 'Doctor', 'Dentiste')}</th>
                <th className="px-4 py-2.5 text-start">{pickLang(lang, 'الشيك', 'Cheque', 'Chèque')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'المبلغ', 'Amount', 'Montant')}</th>
                <th className="px-4 py-2.5" aria-label={pickLang(lang, 'إجراء', 'Action', 'Action')} />
              </tr>
            </thead>
            <tbody>
              {items.map((c) => {
                const due = c.chequeDueDate ?? ''
                const ready = due <= todayIso
                return (
                  <tr key={c.id} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-2.5 font-num whitespace-nowrap">
                      {due} {ready && <Badge tone="warning" className="ms-1">{pickLang(lang, 'جاهز', 'Due', 'Échu')}</Badge>}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{lang === 'ar' ? c.doctorNameAr : c.doctorNameEn}</td>
                    <td className="px-4 py-2.5" style={{ color: 'var(--ink-secondary)' }}>
                      {[c.referenceNumber, c.chequeBankName, c.receiptNumber].filter(Boolean).join(' · ')}
                    </td>
                    <td className={`px-4 py-2.5 text-end font-num font-bold ${blur ? 'finance-blur' : ''}`}>{fmtMoney(c.amount, lang)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="primary" onClick={() => setAction({ cheque: c, kind: 'clear' })}>
                          {pickLang(lang, 'اتصرف', 'Cleared', 'Encaissé')}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setAction({ cheque: c, kind: 'bounce' })}>
                          {pickLang(lang, 'ارتد', 'Bounced', 'Rejeté')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {action && (
        <ChequeActionDialog
          lang={lang}
          action={action}
          todayIso={todayIso}
          onClose={() => setAction(null)}
          onDone={(message) => {
            setAction(null)
            onToast(message)
          }}
        />
      )}
    </Card>
  )
}

function ChequeActionDialog({
  lang,
  action,
  todayIso,
  onClose,
  onDone,
}: {
  lang: Lang
  action: Action
  todayIso: string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const queryClient = useQueryClient()
  const [date, setDate] = useState(todayIso)
  const { cheque, kind } = action
  const clearing = kind === 'clear'
  const mutation = useMutation({
    mutationFn: () =>
      clearing
        ? authedJson(`/api/v1/payments/${cheque.id}/cheque/clear`, { method: 'POST', body: JSON.stringify({ date }) })
        : authedJson(`/api/v1/payments/${cheque.id}/cheque/bounce`, { method: 'POST' }),
    onSuccess: () => {
      for (const key of ['cheques', 'payments', 'accounting-aging', 'accounting-trial', 'accounting-pnl', 'treasury', 'treasury-movements', 'journals', 'ledger', 'balance-sheet'])
        void queryClient.invalidateQueries({ queryKey: [key] })
      onDone(
        clearing
          ? pickLang(lang, 'الشيك اتصرف ودخل البنك.', 'Cheque cleared into the bank.', 'Chèque encaissé.')
          : pickLang(lang, 'الشيك اترد والمبلغ رجع على حساب الدكتور.', 'Cheque bounced; the doctor owes the amount again.', 'Chèque rejeté ; le montant est de nouveau dû.'),
      )
    },
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })
  const name = lang === 'ar' ? cheque.doctorNameAr : cheque.doctorNameEn
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={
        clearing
          ? pickLang(lang, `صرف شيك ${name}`, `Clear ${name}’s cheque`, `Encaisser le chèque de ${name}`)
          : pickLang(lang, `شيك ${name} ارتد؟`, `Did ${name}’s cheque bounce?`, `Le chèque de ${name} est rejeté ?`)
      }
      description={
        clearing
          ? pickLang(lang, `${fmtMoney(cheque.amount, lang)} هتتنقل من الشيكات تحت التحصيل للبنك.`, `${fmtMoney(cheque.amount, lang)} moves from cheques under collection to the bank.`, `${fmtMoney(cheque.amount, lang)} passe en banque.`)
          : pickLang(lang, `التحصيل هيتلغي و${fmtMoney(cheque.amount, lang)} هترجع مديونية على الدكتور، وفواتيره هترجع مفتوحة.`, `The payment is undone: ${fmtMoney(cheque.amount, lang)} is owed again and its invoices reopen.`, `Le paiement est annulé et les factures rouvertes.`)
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={mutation.isPending}>
            {pickLang(lang, 'رجوع', 'Back', 'Retour')}
          </Button>
          <Button variant={clearing ? 'primary' : 'danger'} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {clearing ? pickLang(lang, 'تم الصرف', 'Mark cleared', 'Encaisser') : pickLang(lang, 'الشيك ارتد', 'Mark bounced', 'Rejeter')}
          </Button>
        </div>
      }
    >
      {clearing && (
        <label className="flex flex-col gap-1 text-xs font-semibold">
          {pickLang(lang, 'تاريخ الصرف', 'Cleared on', 'Encaissé le')}
          <input type="date" value={date} max={todayIso} onChange={(e) => setDate(e.target.value)} className="h-10 rounded-xl border px-3 text-sm" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }} />
        </label>
      )}
      {mutation.error instanceof Error && (
        <p className="mt-2 text-xs font-semibold" role="alert" style={{ color: 'var(--semantic-danger)' }}>
          {mutation.error.message}
        </p>
      )}
    </Modal>
  )
}
