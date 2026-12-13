import { fmtMoney, pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import type { JournalLine } from './ledgerShared'

/** The debit and credit lines of one journal entry. */
export function JournalLinesTable({ lang, lines, blur }: { lang: Lang; lines: JournalLine[]; blur?: boolean }) {
  const money = `font-num text-end ${blur ? 'finance-blur' : ''}`
  return (
    <table className="w-full text-xs">
      <thead>
        <tr style={{ color: 'var(--ink-muted)' }}>
          <th className="py-1 text-start font-semibold">{pickLang(lang, 'الحساب', 'Account', 'Compte')}</th>
          <th className="py-1 text-start font-semibold">{pickLang(lang, 'تفاصيل', 'Details', 'Détails')}</th>
          <th className="py-1 text-end font-semibold">{pickLang(lang, 'مدين', 'Debit', 'Débit')}</th>
          <th className="py-1 text-end font-semibold">{pickLang(lang, 'دائن', 'Credit', 'Crédit')}</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l, i) => (
          <tr key={`${l.accountCode}-${i}`}>
            <td className="py-1">
              <span className="font-mono-code">{l.accountCode}</span> {lang === 'ar' ? l.accountNameAr : l.accountNameEn}
            </td>
            <td className="py-1" style={{ color: 'var(--ink-secondary)' }}>
              {[l.doctorName, l.costCenterName, l.memo].filter(Boolean).join(' · ') || '—'}
            </td>
            <td className={money}>{l.debit ? fmtMoney(l.debit, lang) : ''}</td>
            <td className={money}>{l.credit ? fmtMoney(l.credit, lang) : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
