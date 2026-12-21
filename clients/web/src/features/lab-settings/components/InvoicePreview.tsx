import { fmtMoney, pickLang } from '../../../api/enums'
import { Card } from '../../../components/ui/Card'
import type { Lang } from '../../../i18n/translations'
import type { LabProfileDto } from '../types'

/** Sample figures for the preview only; nothing here is a real invoice. */
const SAMPLE_TOTAL = 4400
const SAMPLE_YEAR_SERIAL = '2026-00001'

interface InvoicePreviewProps {
  lang: Lang
  profile: LabProfileDto
  logoUrl: string | null
  stampUrl: string | null
  /** Keys of the payment rows, matching the editor, so each printed line keeps its identity. */
  paymentKeyAt: (index: number) => string | number
}

/** How the printed invoice will look with the current, unsaved settings. */
export function InvoicePreview({ lang, profile, logoUrl, stampUrl, paymentKeyAt }: InvoicePreviewProps) {
  const show = profile.displayOptions
  return (
    <Card className="p-5 xl:col-span-5">
      <p className="mb-3 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
        {pickLang(lang, 'معاينة حية للفاتورة المطبوعة (Live Preview)', 'Live Printed Invoice Preview')}
      </p>
      <div className="space-y-4 rounded-2xl border bg-white p-5 text-[#222831] shadow-lg" aria-label={pickLang(lang, 'معاينة الفاتورة', 'Invoice preview')}>
        <div className="flex items-start justify-between border-b-2 border-[#76ABAE] pb-3">
          <div className="flex items-center gap-3">
            {logoUrl && <img src={logoUrl} alt="" loading="lazy" decoding="async" className="h-12 w-12 object-contain" />}
            <div>
              <h3 className="text-base font-bold text-[#303841]">{lang === 'ar' ? profile.nameAr : profile.nameEn}</h3>
              <p className="text-[11px] text-[#5B6470]">{profile.address}</p>
              <p className="text-[10px] text-[#5B6470]">{profile.phonePrimary}</p>
              {profile.customInvoiceFields.map((cf) => (
                <p key={cf.key} className="text-[10px] font-semibold text-[#3A7578]">
                  {lang === 'ar' ? cf.labelAr : cf.labelEn}: {cf.value}
                </p>
              ))}
            </div>
          </div>
          <span className="rounded-lg bg-[#303841] px-2.5 py-1 text-[10px] font-bold text-white">
            {profile.invoicePrefix}-{SAMPLE_YEAR_SERIAL}
          </span>
        </div>

        <table className="w-full text-[11px]">
          <thead>
            <tr className="bg-[#303841] text-white">
              <th className="p-1.5 text-start">{pickLang(lang, 'البيان', 'Item')}</th>
              {show.showPatientName && <th className="p-1.5 text-start">{pickLang(lang, 'المريض', 'Patient')}</th>}
              {show.showTeethFdi && <th className="p-1.5 text-start">FDI</th>}
              {show.showShade && <th className="p-1.5 text-start">Shade</th>}
              <th className="p-1.5 text-end">{pickLang(lang, 'الإجمالي', 'Total')}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-gray-200">
              <td className="p-1.5 font-semibold">{pickLang(lang, 'تاج إيماكس بريس', 'E.max Press Crown')}</td>
              {show.showPatientName && <td className="p-1.5">أحمد طارق</td>}
              {show.showTeethFdi && <td className="font-mono-code p-1.5">11, 21</td>}
              {show.showShade && <td className="p-1.5">A2</td>}
              <td className="font-num p-1.5 text-end font-bold">{fmtMoney(SAMPLE_TOTAL, lang)}</td>
            </tr>
          </tbody>
        </table>

        <div className="flex items-end justify-between pt-2">
          <div className="space-y-0.5 text-[10px] text-[#5B6470]">
            {show.showPaymentInstructions &&
              profile.paymentInstructions.map((p, i) => (
                <p key={paymentKeyAt(i)}>
                  <strong>{p.method}:</strong> {p.details}
                </p>
              ))}
          </div>
          <div className="rounded-xl bg-[#F5F5F5] px-3 py-2 text-end">
            <p className="font-num text-sm font-bold text-[#303841]">{fmtMoney(SAMPLE_TOTAL, lang)}</p>
          </div>
        </div>

        {show.showStamp && stampUrl && (
          <div className="flex justify-end">
            <img src={stampUrl} alt="" loading="lazy" decoding="async" className="h-14 object-contain opacity-85" />
          </div>
        )}

        {profile.invoiceFooterAr && <p className="border-t border-gray-200 pt-2 text-center text-[10px] text-[#5B6470]">{profile.invoiceFooterAr}</p>}
      </div>
    </Card>
  )
}
