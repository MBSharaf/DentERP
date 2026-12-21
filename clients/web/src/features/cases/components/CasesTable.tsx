import { fmtDate, fmtMoney, pickLang } from '../../../api/enums'
import { Barcode, Eye, Lightning, Paperclip, PencilSimple, Printer, Trash, UserCircle } from '../../../components/icons'
import { ListRowsSkeleton } from '../../../components/Skeleton'
import { Card } from '../../../components/ui/Card'
import { pressable } from '../../../lib/pressable'
import type { CaseSummaryDto } from '../types'
import type { CaseListProps } from './CaseCardList'
import { CaseStatusPill, CasesEmptyMessage, ProgressBar, TryInBadge } from './CaseListParts'

export interface CaseDeleteTarget {
  id: string
  caseNumber: string
  patientName: string
}

interface CasesTableProps extends CaseListProps {
  canEditCase: boolean
  canDeleteCase: boolean
  onEdit: (caseId: string) => void
  onDelete: (target: CaseDeleteTarget) => void
}

const COLUMNS_WITH_PRICE = 7
const COLUMNS_WITHOUT_PRICE = 6

/** The case list on tablets and desktops (md and up). */
export function CasesTable(props: CasesTableProps) {
  const { lang, canSeePrices } = props
  const columnCount = canSeePrices ? COLUMNS_WITH_PRICE : COLUMNS_WITHOUT_PRICE

  return (
    <Card className="hidden overflow-hidden md:block">
      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'رقم الحالة', 'Case #', 'N° Cas')}</th>
              <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'المريض / الدكتور والفرع', 'Patient / Doctor & Branch', 'Patient / Dentiste')}</th>
              <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'التركيبة والأسنان', 'Restoration & Teeth', 'Prothèse & Dents')}</th>
              <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'الحالة والفني المعيّن', 'Status & Assigned Tech', 'Statut & Prothésiste')}</th>
              <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'التسليم', 'Due', 'Échéance')}</th>
              {canSeePrices && <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'القيمة / الفاتورة', 'Total / Billing', 'Montant / Facture')}</th>}
              <th className="px-4 py-3 text-end font-bold">{pickLang(lang, 'إجراءات', 'Actions', 'Actions')}</th>
            </tr>
          </thead>
          <tbody>
            <TableRows {...props} columnCount={columnCount} />
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function TableRows(props: CasesTableProps & { columnCount: number }) {
  const { lang, cases, isLoading, isScopedTech, columnCount } = props
  if (isLoading) {
    return (
      <tr>
        <td colSpan={columnCount} className="p-4">
          <ListRowsSkeleton rows={6} />
        </td>
      </tr>
    )
  }
  if (cases.length === 0) {
    return (
      <tr>
        <td colSpan={columnCount} className="px-4 py-10 text-center" style={{ color: 'var(--ink-muted)' }}>
          <CasesEmptyMessage lang={lang} isScopedTech={isScopedTech} />
        </td>
      </tr>
    )
  }
  return (
    <>
      {cases.map((c) => (
        <CaseRow key={c.id} caseItem={c} {...props} />
      ))}
    </>
  )
}

function CaseRow({ caseItem: c, lang, canSeePrices, financeLocked, canEditCase, canDeleteCase, onOpen, onPrintTicket, onPrintReceipt, onEdit, onDelete }: CasesTableProps & { caseItem: CaseSummaryDto }) {
  return (
    <tr
      {...pressable(() => onOpen(c.id))}
      className="cursor-pointer border-b transition-colors hover:bg-[var(--bg-surface-hover)]"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5">
          <bdi dir="ltr" className="font-mono-code font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
            {c.caseNumber}
          </bdi>
          {c.isUrgent && <Lightning size={13} style={{ color: 'var(--accent-coral)' }} />}
        </div>
        {c.isRemake && (
          <span className="mt-0.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
            {lang === 'ar' ? 'إعادة' : 'Remake'}
            {c.originalResponsibleTechnicianName ? ` · ${c.originalResponsibleTechnicianName}` : ''}
          </span>
        )}
        {c.attachmentCount > 0 && (
          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            <Paperclip size={11} /> {c.attachmentCount}
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <p className="font-bold">{c.patientName}</p>
        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          {c.doctorCode ? <bdi dir="ltr" className="font-mono-code font-bold me-1">[{c.doctorCode}]</bdi> : null}
          {c.doctorNameAr}
          {c.clinicName ? ` · ${c.clinicName}` : ''}
        </p>
        {c.hasTryIn && <TryInBadge lang={lang} status={c.tryInStatus} wording="table" />}
      </td>
      <td className="px-4 py-3">
        <p className="font-semibold">{lang === 'ar' ? c.primaryServiceAr : c.primaryServiceEn}</p>
        <p className="font-mono-code text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          FDI: {c.toothNumbersSummary || '—'} · {c.totalUnits}u · {c.primaryShade}
        </p>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <CaseStatusPill lang={lang} status={c.status} className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold" />
          {c.assignedTechnicianName && (
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--ink-secondary)' }}>
              <UserCircle size={11} />
              {c.assignedTechnicianName}
            </span>
          )}
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <ProgressBar percent={c.progressPercent} trackClassName="h-1.5 w-16 overflow-hidden rounded-full" />
          <span className="font-num text-[10px] font-semibold">{c.progressPercent}%</span>
        </div>
      </td>
      <td className="px-4 py-3 font-num">{fmtDate(c.dueDateUtc)}</td>
      {canSeePrices && (
        <td className="px-4 py-3">
          <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{c.totalAmount != null ? fmtMoney(c.totalAmount, lang) : '—'}</p>
          {c.invoiceNumber ? (
            <bdi dir="ltr" className="font-mono-code text-[10px] font-semibold" style={{ color: 'var(--semantic-success)' }}>
              {c.invoiceNumber}
            </bdi>
          ) : (
            <span className="text-[10px]" style={{ color: 'var(--accent-coral-ink)' }}>
              {lang === 'ar' ? 'غير مفوترة' : 'Uninvoiced'}
            </span>
          )}
        </td>
      )}
      <td className="px-4 py-3 text-end" onClick={(e) => e.stopPropagation()}>
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpen(c.id)}
            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
          >
            <Eye size={14} />
            {lang === 'ar' ? 'التفاصيل' : 'Open'}
          </button>
          <button
            type="button"
            title={pickLang(lang, 'طباعة تذكرة الحالة للمعمل (QR)', 'Print internal lab ticket (QR)', 'Imprimer fiche labo (QR)')}
            aria-label={pickLang(lang, 'طباعة تذكرة الحالة للمعمل (QR)', 'Print internal lab ticket (QR)', 'Imprimer fiche labo (QR)')}
            onClick={() => onPrintTicket(c.id)}
            className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
            style={{ color: 'var(--brand-teal-ink)' }}
          >
            <Barcode size={14} />
          </button>
          <button
            type="button"
            title={pickLang(lang, 'طباعة الإيصال للدكتور / المندوب', 'Print delivery receipt', 'Imprimer le reçu')}
            aria-label={pickLang(lang, 'طباعة الإيصال للدكتور / المندوب', 'Print delivery receipt', 'Imprimer le reçu')}
            onClick={() => onPrintReceipt(c.id)}
            className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
          >
            <Printer size={14} />
          </button>
          {canEditCase && (
            <button
              type="button"
              title={pickLang(lang, 'تعديل الحالة', 'Edit Case', 'Modifier')}
              aria-label={pickLang(lang, 'تعديل الحالة', 'Edit Case', 'Modifier')}
              onClick={() => onEdit(c.id)}
              className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
              style={{ color: 'var(--brand-teal-ink)' }}
            >
              <PencilSimple size={14} />
            </button>
          )}
          {canDeleteCase && (
            <button
              type="button"
              title={pickLang(lang, 'حذف الحالة', 'Delete Case', 'Supprimer')}
              aria-label={pickLang(lang, 'حذف الحالة', 'Delete Case', 'Supprimer')}
              onClick={() => onDelete({ id: c.id, caseNumber: c.caseNumber, patientName: c.patientName })}
              className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
              style={{ color: 'var(--accent-coral-ink)' }}
            >
              <Trash size={14} />
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}
