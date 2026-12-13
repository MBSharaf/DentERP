import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../../api/client'
import { fmtMoney, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { Plus } from '../icons'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Field } from '../ui/Field'
import { Modal } from '../ui/Modal'
import { ACCOUNT_TYPE_LABELS, AccountType, type CostCenter, type LedgerAccount, accountName, say } from './ledgerShared'

interface ReportRow {
  costCenterId?: string | null
  code: string
  name: string
  revenue: number
  expenses: number
  net: number
}

const inputCls = 'h-10 w-full rounded-xl border px-3 text-sm'
const inputStyle = { borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }

/** Cost centers with profit per center, and the lab's own accounts in the chart of accounts. */
export function CostCentersPanel({
  lang,
  blur,
  onOpenLedger,
}: {
  lang: Lang
  blur?: boolean
  onOpenLedger: (code: string, name: string) => void
}) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [editing, setEditing] = useState<CostCenter | 'new' | null>(null)
  const [addingAccount, setAddingAccount] = useState(false)

  const centers = useQuery({ queryKey: ['cost-centers'], queryFn: () => authedJson<CostCenter[]>('/api/v1/accounting/cost-centers') })
  const report = useQuery({
    queryKey: ['cost-center-report', from, to],
    queryFn: () => {
      const params = new URLSearchParams()
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      return authedJson<{ from: string; to: string; rows: ReportRow[] }>(`/api/v1/accounting/cost-centers/report?${params.toString()}`)
    },
  })
  const accounts = useQuery({ queryKey: ['ledger-accounts'], queryFn: () => authedJson<LedgerAccount[]>('/api/v1/accounting/accounts') })
  const money = `font-num text-end ${blur ? 'finance-blur' : ''}`

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-end gap-2 border-b p-4 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="me-auto">
            <h3 className="font-display text-sm font-bold">{pickLang(lang, 'مراكز التكلفة', 'Cost centers', 'Centres de coût')}</h3>
            <p className="mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(
                lang,
                'علّم المصروفات والقيود بقسم أو فرع أو نوع شغل، وشوف ربح كل واحد لوحده.',
                'Tag expenses and entries with a department, branch or product line and see each one’s profit.',
                'Étiquetez dépenses et écritures pour voir le résultat de chaque centre.',
              )}
            </p>
          </div>
          <label className="flex items-center gap-1.5">
            {pickLang(lang, 'من', 'From', 'Du')}
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-lg border px-2 text-xs" style={inputStyle} />
          </label>
          <label className="flex items-center gap-1.5">
            {pickLang(lang, 'إلى', 'To', 'Au')}
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-lg border px-2 text-xs" style={inputStyle} />
          </label>
          <Button size="sm" variant="primary" icon={Plus} onClick={() => setEditing('new')}>
            {pickLang(lang, 'مركز جديد', 'New center', 'Nouveau centre')}
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-2.5 text-start">{pickLang(lang, 'المركز', 'Center', 'Centre')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'الإيرادات', 'Revenue', 'Produits')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'المصروفات', 'Expenses', 'Charges')}</th>
                <th className="px-4 py-2.5 text-end">{pickLang(lang, 'الصافي', 'Net', 'Net')}</th>
                <th className="px-4 py-2.5" aria-label={pickLang(lang, 'إجراء', 'Action', 'Action')} />
              </tr>
            </thead>
            <tbody>
              {report.isError && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center" role="alert">
                    {pickLang(lang, 'مقدرناش نجيب التقرير. جرّب تاني.', 'Could not load the report.', 'Chargement impossible.')}
                  </td>
                </tr>
              )}
              {report.data?.rows.map((r) => {
                const center = centers.data?.find((c) => c.id === r.costCenterId)
                return (
                  <tr key={r.costCenterId ?? 'none'} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-2.5">
                      {r.costCenterId ? (
                        <>
                          <span className="font-mono-code" style={{ color: 'var(--ink-muted)' }}>{r.code}</span> <span className="font-semibold">{r.name}</span>
                          {center && !center.isActive && <Badge className="ms-2">{pickLang(lang, 'موقوف', 'Inactive', 'Inactif')}</Badge>}
                        </>
                      ) : (
                        <span style={{ color: 'var(--ink-secondary)' }}>{pickLang(lang, 'من غير مركز', 'Untagged', 'Sans centre')}</span>
                      )}
                    </td>
                    <td className={`px-4 py-2.5 ${money}`}>{fmtMoney(r.revenue, lang)}</td>
                    <td className={`px-4 py-2.5 ${money}`}>{fmtMoney(r.expenses, lang)}</td>
                    <td className={`px-4 py-2.5 font-bold ${money}`} style={{ color: r.net < 0 ? 'var(--accent-coral-ink)' : undefined }}>
                      {fmtMoney(r.net, lang)}
                    </td>
                    <td className="px-4 py-2.5 text-end">
                      {center && (
                        <button type="button" onClick={() => setEditing(center)} className="btn-surface cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-semibold">
                          {pickLang(lang, 'تعديل', 'Edit', 'Modifier')}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <div>
            <h3 className="font-display text-sm font-bold">{pickLang(lang, 'دليل الحسابات', 'Chart of accounts', 'Plan comptable')}</h3>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'دوس على أي حساب تشوف كل حركاته.', 'Open any account to see all its movements.', 'Ouvrez un compte pour voir ses mouvements.')}
            </p>
          </div>
          <Button size="sm" icon={Plus} onClick={() => setAddingAccount(true)}>
            {pickLang(lang, 'حساب جديد', 'New account', 'Nouveau compte')}
          </Button>
        </div>
        <ul className="divide-y text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
          {accounts.data?.map((a) => (
            <li key={a.code} className="flex items-center gap-3 px-4 py-2" style={{ borderColor: 'var(--border-hairline)' }}>
              <button type="button" onClick={() => onOpenLedger(a.code, accountName(lang, a))} className="flex flex-1 cursor-pointer items-center gap-3 text-start hover:underline">
                <span className="font-mono-code font-bold">{a.code}</span>
                <span className="font-semibold">{accountName(lang, a)}</span>
              </button>
              <span style={{ color: 'var(--ink-muted)' }}>{say(lang, ACCOUNT_TYPE_LABELS[a.accountType] ?? ['', '', ''])}</span>
              {!a.isSystemAccount && <Badge tone="info">{pickLang(lang, 'خاص بالمعمل', 'Lab account', 'Compte du labo')}</Badge>}
            </li>
          ))}
        </ul>
      </Card>

      {editing && <CostCenterDialog lang={lang} center={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {addingAccount && <NewAccountDialog lang={lang} onClose={() => setAddingAccount(false)} />}
    </div>
  )
}

function CostCenterDialog({ lang, center, onClose }: { lang: Lang; center: CostCenter | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [code, setCode] = useState(center?.code ?? '')
  const [name, setName] = useState(center?.name ?? '')
  const [isActive, setIsActive] = useState(center?.isActive ?? true)
  const mutation = useMutation({
    mutationFn: () =>
      authedJson(center ? `/api/v1/accounting/cost-centers/${center.id}` : '/api/v1/accounting/cost-centers', {
        method: center ? 'PUT' : 'POST',
        body: JSON.stringify({ code: code.trim(), name: name.trim(), isActive }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cost-centers'] })
      void queryClient.invalidateQueries({ queryKey: ['cost-center-report'] })
      onClose()
    },
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={center ? pickLang(lang, 'تعديل مركز التكلفة', 'Edit cost center', 'Modifier le centre') : pickLang(lang, 'مركز تكلفة جديد', 'New cost center', 'Nouveau centre de coût')}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={mutation.isPending}>
            {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </Button>
          <Button variant="primary" disabled={!code.trim() || !name.trim()} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {pickLang(lang, 'حفظ', 'Save', 'Enregistrer')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Field label={pickLang(lang, 'الكود', 'Code', 'Code')} hint={pickLang(lang, 'قصير، مثلاً ZR أو CAD', 'Short, e.g. ZR or CAD', 'Court, ex. ZR')} required>
          <input value={code} maxLength={24} onChange={(e) => setCode(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'الاسم', 'Name', 'Nom')} required error={mutation.error instanceof Error ? mutation.error.message : undefined}>
          <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={pickLang(lang, 'مثلاً: قسم الزيركون', 'e.g. Zirconia', 'ex. Zircone')} className={inputCls} style={inputStyle} />
        </Field>
        {center && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            {pickLang(lang, 'شغّال (يقبل حركات جديدة)', 'Active (takes new postings)', 'Actif')}
          </label>
        )}
      </div>
    </Modal>
  )
}

function NewAccountDialog({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [type, setType] = useState<number>(AccountType.Expense)
  const [code, setCode] = useState('')
  const [nameAr, setNameAr] = useState('')
  const [nameEn, setNameEn] = useState('')
  const firstDigit = String(type + 1)
  const mutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/accounting/accounts', {
        method: 'POST',
        body: JSON.stringify({ code: code.trim(), nameAr: nameAr.trim(), nameEn: nameEn.trim() || null, accountType: type }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ledger-accounts'] })
      onClose()
    },
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={pickLang(lang, 'حساب جديد', 'New account', 'Nouveau compte')}
      description={pickLang(lang, 'الكود ٤ أرقام، وأوله بيحدد النوع.', 'Codes are four digits; the first one sets the type.', 'Code à 4 chiffres ; le premier fixe le type.')}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={mutation.isPending}>
            {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </Button>
          <Button variant="primary" disabled={code.trim().length !== 4 || !nameAr.trim()} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {pickLang(lang, 'أضف الحساب', 'Add account', 'Ajouter')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Field label={pickLang(lang, 'النوع', 'Type', 'Type')}>
          <select
            value={type}
            onChange={(e) => {
              setType(Number(e.target.value))
              setCode('')
            }}
            className={inputCls}
            style={inputStyle}
          >
            {Object.values(AccountType).map((t) => (
              <option key={t} value={t}>
                {say(lang, ACCOUNT_TYPE_LABELS[t])}
              </option>
            ))}
          </select>
        </Field>
        <Field label={pickLang(lang, 'الكود', 'Code', 'Code')} hint={pickLang(lang, `يبدأ بـ ${firstDigit}`, `Starts with ${firstDigit}`, `Commence par ${firstDigit}`)} required>
          <input inputMode="numeric" value={code} maxLength={4} onChange={(e) => setCode(e.target.value)} placeholder={`${firstDigit}500`} className={`${inputCls} font-num`} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'الاسم بالعربي', 'Arabic name', 'Nom arabe')} required>
          <input value={nameAr} maxLength={160} onChange={(e) => setNameAr(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
        <Field
          label={pickLang(lang, 'الاسم بالإنجليزي', 'English name', 'Nom anglais')}
          hint={pickLang(lang, 'اختياري', 'Optional', 'Facultatif')}
          error={mutation.error instanceof Error ? mutation.error.message : undefined}
        >
          <input value={nameEn} maxLength={160} onChange={(e) => setNameEn(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
      </div>
    </Modal>
  )
}
