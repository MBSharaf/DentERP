import { fmtMoney, pickLang } from '../../../api/enums'
import { FloppyDisk } from '../../../components/icons'
import type { Lang } from '../../../i18n/translations'
import type { DoctorPriceRow } from '../types'

interface DoctorPricesTabProps {
  lang: Lang
  priceList: DoctorPriceRow[]
  draft: Record<string, string>
  onPriceChange: (serviceId: string, value: string) => void
  isSaving: boolean
  onSave: () => void
}

/** The doctor's own price per service; a blank box keeps the lab's catalog price. */
export function DoctorPricesTab({ lang, priceList, draft, onPriceChange, isSaving, onSave }: DoctorPricesTabProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(lang, 'اترك السعر الخاص فارغاً لاستخدام السعر الافتراضي للمعمل.', 'Leave custom rate empty to inherit the lab catalog price.')}
        </p>
        <button
          type="button"
          disabled={isSaving}
          onClick={onSave}
          className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60"
        >
          <FloppyDisk size={15} />
          {pickLang(lang, 'حفظ الأسعار', 'Save Price List')}
        </button>
      </div>
      {priceList.length === 0 && (
        <p className="py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(lang, 'مفيش أنواع تركيبات في كتالوج المعمل لسه.', 'The lab catalog has no restoration types yet.')}
        </p>
      )}
      <ul className="max-h-[420px] space-y-2 overflow-y-auto">
        {priceList.map((p) => (
          <li
            key={p.labServiceId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs"
            style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <p className="font-bold">{lang === 'ar' ? p.serviceNameAr : p.serviceNameEn}</p>
              <p className="font-num text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {pickLang(lang, 'سعر المعمل الافتراضي: ', 'Lab Default: ')}
                {fmtMoney(p.labDefaultPrice, lang)}
              </p>
            </div>
            <input
              type="number"
              min={0}
              placeholder={String(p.labDefaultPrice)}
              aria-label={pickLang(lang, `سعر خاص لـ ${p.serviceNameAr}`, `Custom price for ${p.serviceNameEn}`)}
              value={draft[p.labServiceId] ?? ''}
              onChange={(e) => onPriceChange(p.labServiceId, e.target.value)}
              className="font-num w-32 rounded-xl border px-3 py-1.5 text-xs font-bold focus:border-[var(--brand-teal)]"
              style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}
