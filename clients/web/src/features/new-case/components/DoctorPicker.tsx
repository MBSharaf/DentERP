import { useId } from 'react'
import { pickLang } from '../../../api/enums'
import { MagnifyingGlass, MapPin, Phone, UserPlus } from '../../../components/icons'
import { translations, type Lang } from '../../../i18n/translations'
import type { useDoctorSelection } from '../hooks/useDoctorSelection'
import { FIELD_CLASS, LABEL_STYLE, SOLID_CONTROL_STYLE, TEAL_CHIP_STYLE, TILE_STYLE } from './formStyles'

interface DoctorPickerProps {
  lang: Lang
  selection: ReturnType<typeof useDoctorSelection>
  onAddDoctor: () => void
}

/** Search by code, name, phone or clinic, then pick; the chosen doctor's card mirrors what the receipt prints. */
export function DoctorPicker({ lang, selection, onAddDoctor }: DoctorPickerProps) {
  const t = translations[lang]
  const selectId = useId()
  const { selectedDoctor, filteredDoctors, pickupAddress } = selection
  const shownAddress = pickupAddress || selectedDoctor?.defaultClinicAddress

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={selectId} className="text-xs font-semibold" style={LABEL_STYLE}>
          {t.doctorLabel} *
        </label>
        <button
          type="button"
          onClick={onAddDoctor}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold transition hover:opacity-80"
          style={TEAL_CHIP_STYLE}
        >
          <UserPlus size={13} />
          {lang === 'ar' ? '+ إضافة دكتور جديد' : '+ Add Doctor'}
        </button>
      </div>
      <div className="mb-2 flex items-center gap-2 rounded-xl border px-3 py-1.5 focus-within:ring-2 focus-within:ring-[var(--brand-teal)]" style={TILE_STYLE}>
        <MagnifyingGlass size={14} style={{ color: 'var(--ink-muted)' }} />
        <input
          type="search"
          value={selection.doctorSearch}
          onChange={(e) => selection.changeSearch(e.target.value)}
          aria-label={pickLang(lang, 'بحث عن دكتور', 'Search doctors')}
          placeholder={pickLang(lang, 'بحث بكود الدكتور (مثال DR-0001) أو الاسم أو العيادة أو الموبايل...', 'Search by doctor code (e.g. DR-0001), name, clinic, or phone...')}
          className="w-full bg-transparent text-xs outline-none"
        />
      </div>
      <select id={selectId} value={selection.doctorId} onChange={(e) => selection.selectDoctor(e.target.value)} className={FIELD_CLASS} style={SOLID_CONTROL_STYLE}>
        {filteredDoctors.length === 0 && <option value="">{lang === 'ar' ? 'لا يوجد دكتور مطابق — أضف دكتور جديد' : 'No matching doctor'}</option>}
        {filteredDoctors.map((d) => (
          <option key={d.id} value={d.id}>
            {d.code ? `[${d.code}] ` : ''}
            {d.fullNameAr} {d.defaultClinicName ? `— ${d.defaultClinicName}` : ''} ({d.phone})
          </option>
        ))}
      </select>
      {selectedDoctor && (
        <div
          className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            {selectedDoctor.code && (
              <bdi dir="ltr" className="font-mono-code rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-extrabold text-[#303841]">
                {selectedDoctor.code}
              </bdi>
            )}
            <span className="font-bold">{selectedDoctor.fullNameAr}</span>
            <span className="inline-flex items-center gap-1 font-num">
              <Phone size={11} /> {selectedDoctor.phone}
            </span>
            {shownAddress && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={11} /> {shownAddress}
              </span>
            )}
          </div>
          <span className="text-[10px] font-semibold opacity-80">
            {pickLang(lang, 'مزامنة تلقائية مع الإيصال ✓', 'Synced to Receipt ✓', 'Synchronisé avec le reçu ✓')}
          </span>
        </div>
      )}
    </div>
  )
}
