import { pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'

type Labels = readonly [ar: string, en: string, fr: string]

/** Account types as the server numbers them. */
export const AccountType = { Asset: 0, Liability: 1, Equity: 2, Revenue: 3, Expense: 4 } as const

export const ACCOUNT_TYPE_LABELS: Record<number, Labels> = {
  [AccountType.Asset]: ['أصول', 'Assets', 'Actifs'],
  [AccountType.Liability]: ['التزامات', 'Liabilities', 'Passifs'],
  [AccountType.Equity]: ['حقوق ملكية', 'Equity', 'Capitaux propres'],
  [AccountType.Revenue]: ['إيرادات', 'Revenue', 'Produits'],
  [AccountType.Expense]: ['مصروفات', 'Expenses', 'Charges'],
}

const SOURCE_LABELS: Record<string, Labels> = {
  Invoice: ['فاتورة', 'Invoice', 'Facture'],
  CreditNote: ['إشعار خصم', 'Credit note', 'Avoir'],
  VoidInvoice: ['إلغاء فاتورة', 'Invoice voided', 'Facture annulée'],
  Payment: ['تحصيل من دكتور', 'Doctor payment', 'Paiement dentiste'],
  PaymentReversal: ['إلغاء تحصيل', 'Payment reversed', 'Paiement annulé'],
  Expense: ['مصروف', 'Expense', 'Dépense'],
  ExpenseReversal: ['إلغاء مصروف', 'Expense reversed', 'Dépense annulée'],
  MaterialPurchase: ['شراء خامات', 'Material purchase', 'Achat de matériaux'],
  SupplierPayment: ['سداد لمورد', 'Supplier payment', 'Paiement fournisseur'],
  OutsourcingPayment: ['دفع تصنيع خارجي', 'Outsourcing payment', 'Paiement sous-traitance'],
  ExternalManufacturing: ['تصنيع خارجي', 'Outsourced work', 'Sous-traitance'],
  TreasuryTransfer: ['تحويل بين الحسابات', 'Transfer', 'Virement interne'],
  OpeningBalance: ['رصيد أول المدة', 'Opening balance', "Solde d'ouverture"],
  CashOverShort: ['فرق جرد الخزنة', 'Cash count difference', 'Écart de caisse'],
  ChequeCleared: ['صرف شيك', 'Cheque cleared', 'Chèque encaissé'],
  ChequeBounced: ['شيك مرتد', 'Cheque bounced', 'Chèque rejeté'],
  FixedAssetPurchase: ['شراء أصل ثابت', 'Fixed asset added', 'Acquisition d’immobilisation'],
  Depreciation: ['إهلاك شهري', 'Monthly depreciation', 'Amortissement'],
  FixedAssetDisposal: ['بيع / تخريد أصل', 'Asset disposal', 'Cession d’immobilisation'],
  YearClose: ['قفل السنة المالية', 'Year-end close', 'Clôture annuelle'],
  Manual: ['قيد يدوي', 'Manual entry', 'Écriture manuelle'],
  ManualReversal: ['إلغاء قيد يدوي', 'Manual entry reversed', 'Écriture contrepassée'],
}

export const SOURCE_TYPES = Object.keys(SOURCE_LABELS)

export const say = (lang: Lang, l: Labels) => pickLang(lang, l[0], l[1], l[2])

export const sourceLabel = (lang: Lang, source: string) => {
  const l = SOURCE_LABELS[source]
  return l ? say(lang, l) : source
}

export interface LedgerAccount {
  id: string
  code: string
  nameAr: string
  nameEn: string
  accountType: number
  isSystemAccount: boolean
  isActive: boolean
}

export interface CostCenter {
  id: string
  code: string
  name: string
  isActive: boolean
}

export interface JournalLine {
  accountCode: string
  accountNameAr: string
  accountNameEn: string
  debit: number
  credit: number
  doctorName?: string | null
  costCenterName?: string | null
  memo?: string | null
}

export interface JournalEntry {
  id: string
  entryNumber: string
  entryDateUtc: string
  sourceType: string
  description: string
  total: number
  isManual: boolean
  reversedByEntryId?: string | null
  reversesEntryId?: string | null
  lines: JournalLine[]
}

export const accountName = (lang: Lang, a: { nameAr: string; nameEn: string }) => (lang === 'ar' ? a.nameAr : a.nameEn)
