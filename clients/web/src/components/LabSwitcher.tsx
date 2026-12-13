import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { fmtMoney, pickLang } from '../api/enums'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'
import { Buildings, Plus } from './icons'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'
import { Field } from './ui/Field'
import { Modal } from './ui/Modal'

/** Matches Denttag.Domain.Enums.LabApprovalStatus. */
const LabApproval = { Approved: 0, Pending: 1, Rejected: 2 } as const
/** Matches Denttag.Domain.Enums.SubscriptionStatus (only the value this screen needs). */
const SUBSCRIPTION_SUSPENDED = 3

interface OwnedLab {
  tenantId: string
  nameAr: string
  nameEn: string
  governorate: string
  city: string
  isCurrent: boolean
  isHome: boolean
  approvalStatus: number
  subscriptionStatus: number
  subscriptionEndsAtUtc: string
  openCases: number
  monthInvoiced: number
  receivables: number
}

const inputCls = 'h-10 w-full rounded-xl border px-3 text-sm'
const inputStyle = { borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }

/** Sidebar button for a lab owner: see every lab they run, move between them, or open a new branch. */
export function LabSwitcher({ lang, onToast, compact }: { lang: Lang; onToast?: (m: string) => void; compact?: boolean }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  if (user?.role !== 'LabOwner') return null
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-surface mb-2 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-bold"
      >
        <Buildings size={14} />
        <span>
          {user.ownsSeveralLabs
            ? pickLang(lang, 'غيّر المعمل', 'Switch lab', 'Changer de labo')
            : pickLang(lang, compact ? 'فروعك' : 'فروعك ومعاملك', compact ? 'Branches' : 'Your labs & branches', 'Vos labos')}
        </span>
      </button>
      {open && <LabSwitcherDialog lang={lang} onClose={() => setOpen(false)} onToast={onToast} />}
    </>
  )
}

function LabSwitcherDialog({ lang, onClose, onToast }: { lang: Lang; onClose: () => void; onToast?: (m: string) => void }) {
  const { switchLab } = useAuth()
  const [adding, setAdding] = useState(false)
  const [nowMs] = useState(() => Date.now())
  const query = useQuery({ queryKey: ['owner-labs'], queryFn: () => authedJson<{ items: OwnedLab[] }>('/api/v1/auth/labs') })
  const switching = useMutation({
    mutationFn: (lab: OwnedLab) => switchLab(lab.tenantId),
    onSuccess: (_, lab) => {
      onClose()
      onToast?.(pickLang(lang, `انت دلوقتي في ${lab.nameAr}.`, `You're now in ${lab.nameEn}.`, `Vous êtes dans ${lab.nameEn}.`))
    },
    // The dialog shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })
  const labs = query.data?.items ?? []
  const name = (l: OwnedLab) => (lang === 'ar' ? l.nameAr : l.nameEn)

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      dismissible={!switching.isPending}
      title={pickLang(lang, 'معاملك وفروعك', 'Your labs', 'Vos laboratoires')}
      description={pickLang(
        lang,
        'كل معمل ليه دكاترته وحالاته وحساباته واشتراكه لوحده. اختار المعمل اللي عايز تشتغل فيه.',
        'Each lab keeps its own doctors, cases, books and subscription. Pick the one to work in.',
        'Chaque labo a ses propres données et abonnement.',
      )}
      footer={
        !adding && (
          <div className="flex justify-between gap-2">
            <Button icon={Plus} onClick={() => setAdding(true)}>
              {pickLang(lang, 'افتح فرع جديد', 'Open a new branch', 'Nouvelle succursale')}
            </Button>
            <Button onClick={onClose}>{pickLang(lang, 'قفل', 'Close', 'Fermer')}</Button>
          </div>
        )
      }
    >
      {query.isError && (
        <p className="text-xs" role="alert">
          {pickLang(lang, 'مقدرناش نجيب معاملك. جرّب تاني.', 'Could not load your labs.', 'Chargement impossible.')}
        </p>
      )}
      <ul className="space-y-2">
        {labs.map((l) => (
          <li
            key={l.tenantId}
            className="flex flex-wrap items-center gap-3 rounded-xl border p-3"
            style={{ borderColor: l.isCurrent ? 'var(--brand-teal)' : 'var(--border-hairline)' }}
          >
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                {name(l)}
                {l.isHome && <Badge>{pickLang(lang, 'المعمل الأساسي', 'Home lab', 'Labo principal')}</Badge>}
                {l.isCurrent && <Badge tone="teal">{pickLang(lang, 'انت فيه دلوقتي', 'Current', 'Actuel')}</Badge>}
                <StatusBadge lab={l} lang={lang} nowMs={nowMs} />
              </p>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                {l.city}، {l.governorate}
              </p>
              <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                <span>
                  {pickLang(lang, 'حالات شغالة', 'Open cases', 'Cas ouverts')} <b className="font-num">{l.openCases}</b>
                </span>
                <span>
                  {pickLang(lang, 'فواتير الشهر', 'Invoiced this month', 'Facturé ce mois')} <b className="font-num">{fmtMoney(l.monthInvoiced, lang)}</b>
                </span>
                <span>
                  {pickLang(lang, 'على الدكاترة', 'Owed by doctors', 'Créances')} <b className="font-num">{fmtMoney(l.receivables, lang)}</b>
                </span>
              </p>
            </div>
            {!l.isCurrent && (
              <Button
                size="sm"
                variant="primary"
                loading={switching.isPending && switching.variables?.tenantId === l.tenantId}
                disabled={switching.isPending}
                onClick={() => switching.mutate(l)}
              >
                {pickLang(lang, 'ادخل المعمل ده', 'Open this lab', 'Ouvrir')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {switching.error instanceof Error && (
        <p className="mt-2 text-xs font-semibold" role="alert" style={{ color: 'var(--semantic-danger)' }}>
          {switching.error.message}
        </p>
      )}
      {adding && (
        <NewBranchForm
          lang={lang}
          onCancel={() => setAdding(false)}
          onDone={() => {
            setAdding(false)
            onToast?.(pickLang(lang, 'الفرع اتسجل ومستني موافقة فريق دنت تاج.', 'Branch added; it waits for Denttag approval.', 'Succursale ajoutée, en attente de validation.'))
          }}
        />
      )}
    </Modal>
  )
}

function StatusBadge({ lab, lang, nowMs }: { lab: OwnedLab; lang: Lang; nowMs: number }) {
  if (lab.approvalStatus === LabApproval.Pending)
    return <Badge tone="warning">{pickLang(lang, 'مستني الموافقة', 'Awaiting approval', 'En attente')}</Badge>
  if (lab.approvalStatus === LabApproval.Rejected) return <Badge tone="danger">{pickLang(lang, 'مرفوض', 'Rejected', 'Refusé')}</Badge>
  const expired = lab.subscriptionStatus === SUBSCRIPTION_SUSPENDED || new Date(lab.subscriptionEndsAtUtc).getTime() <= nowMs
  if (expired) return <Badge tone="danger">{pickLang(lang, 'الاشتراك خلص', 'Subscription ended', 'Abonnement expiré')}</Badge>
  return null
}

function NewBranchForm({ lang, onCancel, onDone }: { lang: Lang; onCancel: () => void; onDone: () => void }) {
  const queryClient = useQueryClient()
  const [nameAr, setNameAr] = useState('')
  const [nameEn, setNameEn] = useState('')
  const [governorate, setGovernorate] = useState('')
  const [city, setCity] = useState('')
  const [phone, setPhone] = useState('')
  const mutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/auth/labs', {
        method: 'POST',
        body: JSON.stringify({
          nameAr: nameAr.trim(),
          nameEn: nameEn.trim() || null,
          governorate: governorate.trim(),
          city: city.trim(),
          phonePrimary: phone.trim(),
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['owner-labs'] })
      onDone()
    },
    // The form shows the error itself; this keeps the global toast from repeating it.
    onError: () => {},
  })
  const ready = nameAr.trim() && governorate.trim() && city.trim() && phone.trim()
  return (
    <div className="mt-4 rounded-xl border p-4" style={{ borderColor: 'var(--border-hairline)' }}>
      <h4 className="text-sm font-bold">{pickLang(lang, 'فرع جديد', 'New branch', 'Nouvelle succursale')}</h4>
      <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
        {pickLang(
          lang,
          'الفرع بيبدأ فاضي بإعدادات المعمل الافتراضية، وليه اشتراك وفترة تجريبية خاصة بيه بتبدأ لما فريق دنت تاج يوافق.',
          'The branch starts empty with default settings, and has its own subscription; its trial starts once Denttag approves it.',
          'La succursale démarre vide, avec son propre abonnement.',
        )}
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label={pickLang(lang, 'اسم الفرع بالعربي', 'Name in Arabic', 'Nom (arabe)')} required>
          <input value={nameAr} maxLength={200} onChange={(e) => setNameAr(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'الاسم بالإنجليزي', 'Name in English', 'Nom (anglais)')} hint={pickLang(lang, 'اختياري', 'Optional', 'Facultatif')}>
          <input value={nameEn} maxLength={200} onChange={(e) => setNameEn(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'المحافظة', 'Governorate', 'Gouvernorat')} required>
          <input value={governorate} maxLength={80} onChange={(e) => setGovernorate(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'المدينة / الحي', 'City / district', 'Ville')} required>
          <input value={city} maxLength={80} onChange={(e) => setCity(e.target.value)} className={inputCls} style={inputStyle} />
        </Field>
        <Field label={pickLang(lang, 'موبايل الفرع', 'Branch mobile', 'Mobile')} hint={pickLang(lang, 'رقم مختلف عن معاملك التانية', 'Different from your other labs', 'Différent des autres labos')} required>
          <input type="tel" inputMode="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} placeholder="01xxxxxxxxx" className={`${inputCls} font-num`} style={inputStyle} />
        </Field>
      </div>
      {mutation.error instanceof Error && (
        <p className="mt-2 text-xs font-semibold" role="alert" style={{ color: 'var(--semantic-danger)' }}>
          {mutation.error.message}
        </p>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <Button onClick={onCancel} disabled={mutation.isPending}>
          {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
        </Button>
        <Button variant="primary" disabled={!ready} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          {pickLang(lang, 'سجّل الفرع', 'Add branch', 'Ajouter')}
        </Button>
      </div>
    </div>
  )
}
