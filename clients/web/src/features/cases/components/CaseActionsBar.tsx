import { CaseStatus, pickLang } from '../../../api/enums'
import { openInvoicePdf } from '../../../api/documents'
import { ArrowCounterClockwise, Barcode, FilePdf, PencilSimple, Printer, Receipt, Trash, Truck } from '../../../components/icons'
import type { Lang } from '../../../i18n/translations'
import type { CasePermissions } from '../hooks/useCasePermissions'
import type { CaseDetailDto } from '../types'

interface CaseActionsBarProps {
  lang: Lang
  detail: CaseDetailDto
  permissions: CasePermissions
  isInvoicing: boolean
  isDelivering: boolean
  onPrintTicket: () => void
  onPrintReceipt: () => void
  onIssueInvoice: () => void
  onDeliver: () => void
  onRemake: () => void
  onEdit: () => void
  onDelete: () => void
}

/** The buttons under the case header: print, invoice, deliver, remake, edit and delete. */
export function CaseActionsBar({
  lang,
  detail,
  permissions,
  isInvoicing,
  isDelivering,
  onPrintTicket,
  onPrintReceipt,
  onIssueInvoice,
  onDeliver,
  onRemake,
  onEdit,
  onDelete,
}: CaseActionsBarProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={onPrintTicket}
        className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
        style={{ color: 'var(--brand-teal-ink)' }}
      >
        <Barcode size={16} />
        {pickLang(lang, 'تذكرة الحالة (للمعمل · QR)', 'Lab Ticket (QR)', 'Fiche labo (QR)')}
      </button>

      <button type="button" onClick={onPrintReceipt} className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold">
        <Printer size={16} />
        {pickLang(lang, 'طباعة الإيصال (للدكتور)', 'Delivery Receipt', 'Reçu de livraison')}
      </button>

      {permissions.canManageInvoices && <InvoiceButtons lang={lang} detail={detail} isInvoicing={isInvoicing} onIssueInvoice={onIssueInvoice} />}

      {permissions.canAssign && detail.status < CaseStatus.Delivered && (
        <button
          type="button"
          disabled={isDelivering}
          onClick={onDeliver}
          className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
        >
          <Truck size={15} style={{ color: 'var(--brand-teal-ink)' }} />
          {lang === 'ar' ? 'تسليم للعيادة' : 'Mark Delivered'}
        </button>
      )}

      {permissions.canAssign && (
        <button type="button" onClick={onRemake} className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold">
          <ArrowCounterClockwise size={15} style={{ color: 'var(--accent-coral)' }} />
          {lang === 'ar' ? 'إعادة تصنيع (Remake)' : 'Create Remake'}
        </button>
      )}

      {permissions.canEditCase && (
        <button
          type="button"
          onClick={onEdit}
          className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          style={{ color: 'var(--brand-teal-ink)' }}
        >
          <PencilSimple size={14} />
          {pickLang(lang, 'تعديل الحالة', 'Edit Case', 'Modifier')}
        </button>
      )}

      {permissions.canDeleteCase && (
        <button
          type="button"
          onClick={onDelete}
          className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          style={{ color: 'var(--accent-coral-ink)' }}
        >
          <Trash size={14} />
          {pickLang(lang, 'حذف الحالة', 'Delete Case', 'Supprimer')}
        </button>
      )}
    </div>
  )
}

function InvoiceButtons({ lang, detail, isInvoicing, onIssueInvoice }: { lang: Lang; detail: CaseDetailDto; isInvoicing: boolean; onIssueInvoice: () => void }) {
  const invoiceId = detail.invoiceId
  if (!invoiceId) {
    return (
      <button
        type="button"
        disabled={isInvoicing}
        onClick={onIssueInvoice}
        className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
      >
        <Receipt size={15} />
        {pickLang(lang, 'إصدار فاتورة للحالة', 'Issue invoice', 'Émettre la facture')}
      </button>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void openInvoicePdf(invoiceId, 'receipt', lang)}
        className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
      >
        <Receipt size={15} />
        {pickLang(lang, `الإيصال (${detail.invoiceNumber})`, `Receipt (${detail.invoiceNumber})`, `Reçu (${detail.invoiceNumber})`)}
      </button>
      <button
        type="button"
        onClick={() => void openInvoicePdf(invoiceId, 'invoice', lang)}
        className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
        style={{ color: 'var(--semantic-success)' }}
      >
        <FilePdf size={15} />
        {pickLang(lang, 'الفاتورة', 'Invoice', 'Facture')}
      </button>
    </>
  )
}
