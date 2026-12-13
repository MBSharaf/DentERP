import { useQuery } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { authedJson } from '../../api/client'
import { pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { CaretDown } from '../icons'
import { Badge, type BadgeTone } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface AuditLog {
  id: string
  actorName: string
  actorRole: string
  action: string
  entityType: string
  entityId: string
  detailsJson: string
  createdAtUtc: string
}

interface AuditPage {
  items: AuditLog[]
  totalPages: number
}

type Labels = readonly [ar: string, en: string, fr: string]

/** Entity groups the owner filters by; "all" sends no filter. */
const GROUPS = {
  money: {
    label: ['الفلوس والحسابات', 'Money & books', 'Finances'],
    types: 'Expense,Payment,Invoice,JournalEntry,CashClose,Laboratory,SupplierPayment,MaterialPurchase,OutsourcingPayment,TechnicianPayrollSettlement',
  },
  cases: { label: ['الحالات', 'Cases', 'Cas'], types: 'DentalCase,CaseItem,CaseStage,CaseAttachment,CaseDesign' },
  doctors: { label: ['الدكاترة', 'Doctors', 'Dentistes'], types: 'Doctor,DoctorClinic,DoctorServicePrice,DoctorPortalLink' },
  all: { label: ['كل حاجة', 'Everything', 'Tout'], types: '' },
} as const satisfies Record<string, { label: Labels; types: string }>

type GroupKey = keyof typeof GROUPS

const ENTITY_LABELS: Record<string, Labels> = {
  Expense: ['مصروف', 'Expense', 'Dépense'],
  Payment: ['تحصيل', 'Payment', 'Paiement'],
  PaymentAllocation: ['توزيع تحصيل', 'Payment allocation', 'Affectation'],
  Invoice: ['فاتورة', 'Invoice', 'Facture'],
  InvoiceLine: ['بند فاتورة', 'Invoice line', 'Ligne de facture'],
  JournalEntry: ['قيد يومية', 'Journal entry', 'Écriture'],
  JournalLine: ['سطر قيد', 'Journal line', "Ligne d'écriture"],
  CashClose: ['تقفيل خزنة', 'Cash close', 'Clôture de caisse'],
  Laboratory: ['إعدادات المعمل', 'Lab settings', 'Paramètres du labo'],
  DentalCase: ['حالة', 'Case', 'Cas'],
  CaseItem: ['شغل في حالة', 'Case item', 'Élément de cas'],
  CaseStage: ['مرحلة حالة', 'Case stage', 'Étape'],
  CaseAttachment: ['مرفق حالة', 'Case file', 'Fichier'],
  Doctor: ['دكتور', 'Doctor', 'Dentiste'],
  DoctorClinic: ['عيادة دكتور', 'Clinic', 'Cabinet'],
  DoctorServicePrice: ['سعر خاص لدكتور', 'Doctor price', 'Prix dentiste'],
  Supplier: ['مورد', 'Supplier', 'Fournisseur'],
  SupplierPayment: ['دفعة لمورد', 'Supplier payment', 'Paiement fournisseur'],
  MaterialPurchase: ['شراء خامات', 'Material purchase', 'Achat'],
  InventoryItem: ['صنف مخزن', 'Stock item', 'Article'],
}

const ACTIONS: Record<string, { label: Labels; tone: BadgeTone }> = {
  Added: { label: ['إضافة', 'Added', 'Ajout'], tone: 'success' },
  Modified: { label: ['تعديل', 'Changed', 'Modification'], tone: 'info' },
  Deleted: { label: ['حذف', 'Deleted', 'Suppression'], tone: 'danger' },
  ExportFullTenantZip: { label: ['تصدير نسخة كاملة', 'Full export', 'Export complet'], tone: 'neutral' },
}

const ROLE_LABELS: Record<string, Labels> = {
  LabOwner: ['صاحب المعمل', 'Owner', 'Propriétaire'],
  LabManager: ['مدير', 'Manager', 'Gérant'],
  Accountant: ['محاسب', 'Accountant', 'Comptable'],
  Receptionist: ['استقبال', 'Reception', 'Accueil'],
  Supervisor: ['مشرف', 'Supervisor', 'Superviseur'],
  Technician: ['فني', 'Technician', 'Technicien'],
  System: ['النظام', 'System', 'Système'],
}

const FIELD_LABELS: Record<string, Labels> = {
  Amount: ['المبلغ', 'Amount', 'Montant'],
  Status: ['الحالة', 'Status', 'Statut'],
  Description: ['الوصف', 'Description', 'Description'],
  IsReversed: ['ملغي بقيد عكسي', 'Reversed', 'Contrepassé'],
  ReversalReason: ['سبب الإلغاء', 'Reversal reason', 'Motif'],
  ReversedAtUtc: ['وقت الإلغاء', 'Reversed at', 'Contrepassé le'],
  ReversedByName: ['ألغاه', 'Reversed by', 'Contrepassé par'],
  BooksLockedAtUtc: ['وقت القفل', 'Locked at', 'Clôturé le'],
  BooksLockedByName: ['قفلها', 'Locked by', 'Clôturé par'],
  BooksLockedThroughDate: ['الدفاتر مقفولة لحد', 'Books locked through', "Livres clôturés jusqu'au"],
  PaidAmount: ['المدفوع', 'Paid', 'Payé'],
  BalanceDue: ['الباقي', 'Balance due', 'Reste dû'],
  TotalAmount: ['الإجمالي', 'Total', 'Total'],
  OpeningBalance: ['رصيد أول المدة', 'Opening balance', "Solde d'ouverture"],
}

/** Housekeeping columns that change on every save and say nothing to the reader. */
const HIDDEN_FIELDS = new Set(['UpdatedAtUtc', 'CreatedAtUtc', 'TenantId', 'Id', 'ConcurrencyStamp', 'CreatedByUserId'])

const PAGE_SIZE = 25
const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
}

interface Change {
  field: string
  from?: unknown
  to?: unknown
}

function say(lang: Lang, l: Labels): string {
  return pickLang(lang, l[0], l[1], l[2])
}

function label(lang: Lang, map: Record<string, Labels>, key: string): string {
  const l = map[key]
  return l ? say(lang, l) : key
}

// ISO timestamps as the server serialises them, e.g. 2026-12-13T14:28:15.21+00:00.
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

function show(value: unknown, format: Intl.DateTimeFormat): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '✓' : '✗'
  if (typeof value === 'string' && ISO_TIMESTAMP.test(value)) return format.format(new Date(value))
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** The interceptor stores {"Field": value} for additions and {"Field": {"From", "To"}} for changes. */
function parseChanges(json: string): Change[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return []
  }
  if (!parsed || typeof parsed !== 'object') return []
  return Object.entries(parsed as Record<string, unknown>)
    .filter(([field]) => !HIDDEN_FIELDS.has(field))
    .map(([field, value]) => {
      if (value && typeof value === 'object' && 'From' in value && 'To' in value) {
        const v = value as { From: unknown; To: unknown }
        return { field, from: v.From, to: v.To }
      }
      return { field, to: value }
    })
}

function buildQuery(group: GroupKey, from: string, to: string, page: number): string {
  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
  if (GROUPS[group].types) params.set('entityTypes', GROUPS[group].types)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  return `/api/v1/lab/audit-logs?${params.toString()}`
}

/**
 * Who changed what and when, read from the automatic audit log. Every save of a lab record is
 * written there by the server; this panel only reads it.
 */
export function AuditLogPanel({ lang, initialGroup = 'all' }: { lang: Lang; initialGroup?: GroupKey }) {
  const [group, setGroup] = useState<GroupKey>(initialGroup)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['lab-audit', group, from, to, page],
    queryFn: () => authedJson<AuditPage>(buildQuery(group, from, to, page)),
  })
  const items = query.data?.items ?? []
  const totalPages = query.data?.totalPages ?? 1
  const timeFormat = new Intl.DateTimeFormat('en-CA', TIME_FORMAT)

  const resetPage = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-end gap-3 border-b p-4" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={pickLang(lang, 'نوع التعديلات', 'What changed', 'Type')}>
          {(Object.keys(GROUPS) as GroupKey[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={group === key}
              onClick={() => resetPage(setGroup)(key)}
              className={`h-8 cursor-pointer rounded-lg px-3 text-xs font-semibold ${group === key ? 'btn-coral' : 'btn-surface'}`}
            >
              {say(lang, GROUPS[key].label)}
            </button>
          ))}
        </div>
        <label className="ms-auto flex items-center gap-1.5 text-xs">
          {pickLang(lang, 'من', 'From', 'Du')}
          <input type="date" value={from} max={to || undefined} onChange={(e) => resetPage(setFrom)(e.target.value)} className="h-8 rounded-lg border px-2 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }} />
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          {pickLang(lang, 'إلى', 'To', 'Au')}
          <input type="date" value={to} min={from || undefined} onChange={(e) => resetPage(setTo)(e.target.value)} className="h-8 rounded-lg border px-2 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }} />
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'الوقت', 'Time', 'Heure')}</th>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'مين', 'Who', 'Qui')}</th>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'عمل إيه', 'Action', 'Action')}</th>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'على إيه', 'Record', 'Élément')}</th>
              <th className="px-4 py-2.5" aria-label={pickLang(lang, 'التفاصيل', 'Details', 'Détails')} />
            </tr>
          </thead>
          <tbody>
            {query.isError && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center" role="alert">
                  {pickLang(lang, 'مقدرناش نجيب السجل. جرّب تاني.', 'Could not load the log. Try again.', 'Chargement impossible.')}
                </td>
              </tr>
            )}
            {!query.isLoading && !query.isError && items.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'مفيش تعديلات في الفترة دي.', 'No changes in this range.', 'Aucune modification.')}
                </td>
              </tr>
            )}
            {items.map((a) => {
              const action = ACTIONS[a.action]
              const open = openId === a.id
              const changes = open ? parseChanges(a.detailsJson) : []
              return (
                <Fragment key={a.id}>
                  <tr className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-2.5 font-num whitespace-nowrap">{timeFormat.format(new Date(a.createdAtUtc))}</td>
                    <td className="px-4 py-2.5">
                      <span className="font-semibold">{a.actorName}</span>{' '}
                      <span style={{ color: 'var(--ink-muted)' }}>· {label(lang, ROLE_LABELS, a.actorRole)}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={action?.tone ?? 'neutral'}>{action ? say(lang, action.label) : a.action}</Badge>
                    </td>
                    <td className="px-4 py-2.5">{label(lang, ENTITY_LABELS, a.entityType)}</td>
                    <td className="px-4 py-2.5 text-end">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenId(open ? null : a.id)}
                        className="btn-surface inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs"
                      >
                        {pickLang(lang, 'التفاصيل', 'Details', 'Détails')}
                        <CaretDown size={12} className={open ? 'rotate-180' : ''} />
                      </button>
                    </td>
                  </tr>
                  {open && (
                    <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                      <td colSpan={5} className="px-4 py-3">
                        {changes.length === 0 ? (
                          <p style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'مفيش تفاصيل إضافية.', 'No further details.', 'Pas de détails.')}</p>
                        ) : (
                          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr]">
                            {changes.map((c) => (
                              <Fragment key={c.field}>
                                <dt className="font-semibold">{label(lang, FIELD_LABELS, c.field)}</dt>
                                <dd className="font-num break-all">
                                  {'from' in c ? (
                                    <>
                                      <span style={{ color: 'var(--ink-muted)' }}>{show(c.from, timeFormat)}</span> {lang === 'ar' ? '←' : '→'} {show(c.to, timeFormat)}
                                    </>
                                  ) : (
                                    show(c.to, timeFormat)
                                  )}
                                </dd>
                              </Fragment>
                            ))}
                          </dl>
                        )}
                        <p className="mt-2 font-mono-code" style={{ color: 'var(--ink-muted)' }}>
                          {a.entityType} · {a.entityId}
                        </p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 p-3 text-xs">
          <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {pickLang(lang, 'الأحدث', 'Newer', 'Plus récent')}
          </Button>
          <span className="font-num">
            {page} / {totalPages}
          </span>
          <Button size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            {pickLang(lang, 'الأقدم', 'Older', 'Plus ancien')}
          </Button>
        </div>
      )}
    </Card>
  )
}
