import { Check, FolderUp, Printer, Sparkles, Zap } from 'lucide-react'
import { useState } from 'react'
import { FdiOdontogram } from '../components/FdiOdontogram'
import { translations, type Lang } from '../i18n/translations'

interface CaseWorkstationPreviewProps {
  lang: Lang
}

const DOCTORS = [
  { id: '1', nameAr: 'د. أحمد محمود — عيادة مدينة نصر', nameEn: 'Dr. Ahmed Mahmoud — Nasr City Clinic', address: 'شارع عباس العقاد، مدينة نصر، القاهرة', customRate: true, rateOffset: -100 },
  { id: '2', nameAr: 'د. سارة عبد الرحمن — عيادة المعادي', nameEn: 'Dr. Sara Abdelrahman — Maadi Clinic', address: 'شارع 9، المعادي، القاهرة', customRate: false, rateOffset: 0 },
  { id: '3', nameAr: 'د. كريم حسن — مركز الشيخ زايد', nameEn: 'Dr. Karim Hassan — Sheikh Zayed Center', address: 'الحي الرابع، الشيخ زايد، الجيزة', customRate: true, rateOffset: -50 },
]

const SERVICES = [
  { id: 'emax', nameAr: 'تاج إيماكس بريس (E.max)', nameEn: 'E.max Press Crown', price: 2200 },
  { id: 'zirc-mono', nameAr: 'تاج زيركون مونوليثيك', nameEn: 'Zirconia Monolithic Crown', price: 1400 },
  { id: 'zirc-layer', nameAr: 'تاج زيركون لايرد (طبقات)', nameEn: 'Zirconia Layered Crown', price: 1850 },
  { id: 'veneer', nameAr: 'فينير إيماكس تجميلي', nameEn: 'E.max Cosmetic Veneer', price: 2500 },
  { id: 'pfm', nameAr: 'تاج بورسلين على معدن (PFM)', nameEn: 'PFM Crown', price: 850 },
  { id: 'implant', nameAr: 'دعامة زرعة + تاج زيركون', nameEn: 'Implant Abutment + Zirconia', price: 3200 },
]

const SHADES = [
  { code: 'A1', swatch: '#F6F1E4' },
  { code: 'A2', swatch: '#EFE6CE' },
  { code: 'A3', swatch: '#E6D6B3' },
  { code: 'A3.5', swatch: '#DEC89C' },
  { code: 'B1', swatch: '#F5F3E8' },
  { code: 'B2', swatch: '#ECE6CF' },
  { code: 'C1', swatch: '#E7E4D8' },
  { code: 'D2', swatch: '#E4DFCE' },
  { code: 'BL1', swatch: '#FFFFFF' },
  { code: 'BL2', swatch: '#FBFBF7' },
  { code: 'BL3', swatch: '#F6F4EA' },
]

const IMPRESSIONS = [
  { value: 'scan', ar: 'مسح فموي رقمي (Intraoral Scan)', en: 'Intraoral Digital Scan' },
  { value: 'gypsum', ar: 'موديل جبس', en: 'Gypsum Cast' },
  { value: 'bite', ar: 'فكين مع تسجيل العضة', en: 'Dual Arch + Bite Registration' },
  { value: 'silicone', ar: 'طبعة سيليكون', en: 'Silicone Impression' },
]

export function CaseWorkstationPreview({ lang }: CaseWorkstationPreviewProps) {
  const t = translations[lang]
  const [doctorId, setDoctorId] = useState(DOCTORS[0].id)
  const [patientName, setPatientName] = useState(lang === 'ar' ? 'أحمد محمود (تجربة)' : 'Ahmed Mahmoud (Demo)')
  const [dueDate, setDueDate] = useState('2026-12-06')
  const [deliveryMethod, setDeliveryMethod] = useState<'courier' | 'pickup'>('courier')
  const [isUrgent, setIsUrgent] = useState(false)
  const [notes, setNotes] = useState('')
  const [serviceId, setServiceId] = useState('emax')
  const [isMockup, setIsMockup] = useState(false)
  const [selectedTeeth, setSelectedTeeth] = useState<string[]>(['11', '12', '21'])
  const [shade, setShade] = useState('A2')
  const [impression, setImpression] = useState('scan')
  const [deposit, setDeposit] = useState<number>(0)
  const [stages, setStages] = useState<Record<string, boolean>>({
    Design: true,
    Milling: true,
    Layering: true,
    Glazing: true,
    QC: true,
  })
  const [attachedFiles, setAttachedFiles] = useState<string[]>(['upper-arch-scan.stl'])
  const [savedNotice, setSavedNotice] = useState(false)

  const doctor = DOCTORS.find((d) => d.id === doctorId) ?? DOCTORS[0]
  const service = SERVICES.find((s) => s.id === serviceId) ?? SERVICES[0]
  const baseUnitPrice = isMockup ? 350 : Math.max(0, service.price + doctor.rateOffset)
  const totalAmount = baseUnitPrice * selectedTeeth.length
  const remaining = Math.max(0, totalAmount - deposit)

  const toggleTooth = (fdi: string) => {
    setSelectedTeeth((prev) =>
      prev.includes(fdi) ? prev.filter((item) => item !== fdi) : [...prev, fdi],
    )
  }

  const toggleStage = (key: string) => {
    if (isMockup && key !== 'Design') return
    setStages((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const fmt = (n: number) =>
    `${new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-EG').format(n)} ${t.currency}`

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs"
        style={{
          backgroundColor: 'var(--bg-teal-tint)',
          borderColor: 'var(--brand-teal)',
          color: 'var(--brand-teal-ink)',
        }}
      >
        <span className="inline-flex items-center gap-2 font-medium">
          <Sparkles className="h-4 w-4" />
          {t.casePreviewNote}
        </span>
        <bdi dir="ltr" className="font-mono-num font-bold">
          CASE-2026-00001
        </bdi>
      </div>

      {/* Exact Exocad-Style Two-Column Workstation (Matching Owner's LabStage Reference) */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setSavedNotice(true)
          setTimeout(() => setSavedNotice(false), 2600)
        }}
        className="grid grid-cols-1 gap-5 lg:grid-cols-12"
      >
        {/* Start Column (7 cols): Doctor, Patient, Notes, Attachments, Live Summary, Stages */}
        <section className="bento-card space-y-4 p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <h2 className="font-display text-lg font-bold">{t.caseTitle}</h2>
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {t.createdDate}: <bdi dir="ltr" className="font-mono-num">2026-12-02</bdi>
            </span>
          </div>

          {/* Box 1: Patient, Doctor, Dates & Delivery */}
          <div
            className="space-y-3.5 rounded-2xl border p-4"
            style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {t.patientLabel}
              </label>
              <input
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder={t.patientPlaceholder}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:border-[var(--brand-teal)]"
                style={{
                  backgroundColor: 'var(--bg-surface-1)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {t.doctorLabel}
              </label>
              <select
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:border-[var(--brand-teal)]"
                style={{
                  backgroundColor: 'var(--bg-surface-1)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                {DOCTORS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {lang === 'ar' ? d.nameAr : d.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  {t.dueDateLabel}
                </label>
                <input
                  type="date"
                  dir="ltr"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="font-mono-num w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:border-[var(--brand-teal)]"
                  style={{
                    backgroundColor: 'var(--bg-surface-1)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  {t.deliveryLabel}
                </label>
                <select
                  value={deliveryMethod}
                  onChange={(e) => setDeliveryMethod(e.target.value as 'courier' | 'pickup')}
                  className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:border-[var(--brand-teal)]"
                  style={{
                    backgroundColor: 'var(--bg-surface-1)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <option value="courier">{t.deliveryCourier}</option>
                  <option value="pickup">{t.deliveryPickup}</option>
                </select>
              </div>
            </div>

            {deliveryMethod === 'courier' && (
              <div>
                <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  {t.clinicAddressLabel}
                </label>
                <input
                  type="text"
                  defaultValue={doctor.address}
                  key={doctor.id}
                  className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none focus:border-[var(--brand-teal)]"
                  style={{
                    backgroundColor: 'var(--bg-surface-1)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                />
              </div>
            )}

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={isUrgent}
                onChange={(e) => setIsUrgent(e.target.checked)}
                className="h-4 w-4 accent-[#FF5722]"
              />
              <Zap className="h-3.5 w-3.5" style={{ color: 'var(--accent-coral)' }} />
              <span style={{ color: isUrgent ? 'var(--accent-coral-ink)' : 'var(--ink-secondary)' }}>
                {t.urgentLabel}
              </span>
            </label>
          </div>

          {/* Box 2: Notes & Scan Attachments */}
          <div
            className="space-y-3 rounded-2xl border p-4"
            style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {t.notesLabel}
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.notesPlaceholder}
                className="w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:border-[var(--brand-teal)]"
                style={{
                  backgroundColor: 'var(--bg-surface-1)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition hover:border-[var(--brand-teal)]"
                style={{
                  backgroundColor: 'var(--bg-surface-1)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <FolderUp className="h-4 w-4" style={{ color: 'var(--brand-teal-ink)' }} />
                {t.attachBtn}
                <input
                  type="file"
                  multiple
                  accept=".stl,.ply,.obj,.dcm,.png,.jpg,.jpeg,.webp,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const names = Array.from(e.target.files ?? []).map((f) => f.name)
                    if (names.length) setAttachedFiles((prev) => [...prev, ...names])
                  }}
                />
              </label>
              <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {t.attachHint}
              </span>
            </div>

            {attachedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachedFiles.map((file, idx) => (
                  <span
                    key={`${file}-${idx}`}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1 text-xs font-medium"
                    style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
                  >
                    <bdi dir="ltr" className="font-mono-num">
                      {file}
                    </bdi>
                    <button
                      type="button"
                      onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="cursor-pointer opacity-70 hover:opacity-100"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Box 3: Live Financial Summary Card */}
          <div
            aria-live="polite"
            className="rounded-2xl border p-4"
            style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-surface-1)' }}>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.summaryPatient}</p>
                <p className="mt-1 truncate text-sm font-bold">{patientName || '—'}</p>
              </div>
              <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-surface-1)' }}>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.summaryTeethCount}</p>
                <p className="font-mono-num mt-1 text-lg font-bold">{selectedTeeth.length}</p>
              </div>
              <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-surface-1)' }}>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.summaryType}</p>
                <p className="mt-1 truncate text-xs font-bold">
                  {isMockup ? 'Mockup' : lang === 'ar' ? service.nameAr : service.nameEn}
                </p>
              </div>
              <div className="bento-hero rounded-xl p-3">
                <p className="text-[11px] text-white/70">{t.summaryTotal}</p>
                <p className="font-mono-num mt-1 text-lg font-bold">{fmt(totalAmount)}</p>
              </div>
              <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-surface-1)' }}>
                <label className="block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {t.summaryDeposit}
                </label>
                <input
                  type="number"
                  min={0}
                  max={totalAmount}
                  value={deposit}
                  onChange={(e) => setDeposit(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono-num mt-1 w-full rounded-lg border px-2 py-1 text-sm font-semibold outline-none focus:border-[var(--brand-teal)]"
                  style={{
                    backgroundColor: 'var(--bg-surface-2)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>
              <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-surface-1)' }}>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.summaryRemaining}</p>
                <p className="font-mono-num mt-1 text-base font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                  {fmt(remaining)}
                </p>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              <span
                className="rounded-full px-2.5 py-0.5 font-semibold"
                style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
              >
                {doctor.customRate && !isMockup ? t.summaryPriceBadgeDoctor : t.summaryPriceBadgeLab} · {fmt(baseUnitPrice)} / {t.unitSingular}
              </span>
            </div>
          </div>

          {/* Box 4: Production Stages */}
          <div>
            <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              {t.stagesLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'Design', label: t.stageDesign },
                { key: 'Milling', label: t.stageMilling },
                { key: 'Layering', label: t.stageLayering },
                { key: 'Glazing', label: t.stageGlazing },
                { key: 'QC', label: t.stageQc },
              ].map((st) => {
                const active = isMockup ? st.key === 'Design' : stages[st.key]
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => toggleStage(st.key)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition"
                    style={{
                      backgroundColor: active ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
                      borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                      color: active ? '#ffffff' : 'var(--ink-muted)',
                    }}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                    {st.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              className="flex-1 cursor-pointer rounded-2xl px-5 py-3 text-sm font-bold text-white shadow-md transition hover:opacity-95"
              style={{ backgroundColor: 'var(--accent-coral)' }}
            >
              {t.submitCaseBtn}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition hover:border-[var(--brand-teal)]"
              style={{
                backgroundColor: 'var(--bg-surface-2)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Printer className="h-4 w-4" />
              {t.submitPrintBtn}
            </button>
          </div>

          {savedNotice && (
            <div
              className="rounded-xl px-4 py-2.5 text-xs font-semibold"
              style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
            >
              {lang === 'ar'
                ? 'تمت معاينة حساب الحالة بنجاح — حفظ الحالات الفعلي في SQL Server هيشتغل في المرحلة 3!'
                : 'Case preview validated — real SQL Server persistence lands in Phase 3!'}
            </div>
          )}
        </section>

        {/* End Column (5 cols): Restoration Type, Mockup, Interactive 32-Tooth FDI Odontogram, Shade & Impression */}
        <section className="bento-card space-y-4 p-5 lg:col-span-5">
          <div className="border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <h2 className="font-display text-lg font-bold">{t.teethSectionTitle}</h2>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              {t.restorationLabel}
            </label>
            <select
              value={serviceId}
              disabled={isMockup}
              onChange={(e) => setServiceId(e.target.value)}
              className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:border-[var(--brand-teal)] disabled:opacity-50"
              style={{
                backgroundColor: 'var(--bg-surface-2)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              {SERVICES.map((sv) => (
                <option key={sv.id} value={sv.id}>
                  {lang === 'ar' ? sv.nameAr : sv.nameEn} — {fmt(sv.price)}
                </option>
              ))}
            </select>
          </div>

          <label
            className="flex cursor-pointer items-start gap-3 rounded-2xl border p-3"
            style={{
              backgroundColor: isMockup ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
              borderColor: isMockup ? 'var(--brand-teal)' : 'var(--border-hairline)',
            }}
          >
            <input
              type="checkbox"
              checked={isMockup}
              onChange={(e) => setIsMockup(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#3E787B]"
            />
            <span>
              <strong className="block text-xs font-bold">{t.mockupTitle}</strong>
              <small className="block text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                {t.mockupDesc}
              </small>
            </span>
          </label>

          {/* Interactive 32-Tooth FDI Odontogram */}
          <FdiOdontogram
            selected={selectedTeeth}
            onToggle={toggleTooth}
            onSelectPreset={setSelectedTeeth}
            labels={{
              hint: t.odontogramHint,
              quickCentrals: t.quickCentrals,
              quickUpperAnt: t.quickUpperAnt,
              quickLowerAnt: t.quickLowerAnt,
              quickClear: t.quickClear,
            }}
          />

          {/* Shade & Impression Mode */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {t.shadeLabel}
              </label>
              <div className="flex items-center gap-2">
                <span
                  className="h-9 w-9 shrink-0 rounded-xl border"
                  style={{
                    backgroundColor: SHADES.find((s) => s.code === shade)?.swatch ?? '#EFE6CE',
                    borderColor: 'var(--border-strong)',
                  }}
                />
                <select
                  value={shade}
                  onChange={(e) => setShade(e.target.value)}
                  className="font-mono-num w-full rounded-xl border px-3 py-2 text-sm font-semibold outline-none focus:border-[var(--brand-teal)]"
                  style={{
                    backgroundColor: 'var(--bg-surface-2)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  {SHADES.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {t.impressionLabel}
              </label>
              <select
                value={impression}
                onChange={(e) => setImpression(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-[var(--brand-teal)]"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                {IMPRESSIONS.map((imp) => (
                  <option key={imp.value} value={imp.value}>
                    {lang === 'ar' ? imp.ar : imp.en}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>
      </form>
    </div>
  )
}
