import { useMutation, useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { authedJson } from '../api/client'
import {
  DeliveryMethod,
  IMPRESSION_LABELS,
  VITA_3D_MASTER_SHADES,
  VITA_CLASSICAL_SHADES,
  VITA_SHADES,
  fmtDate,
  isVita3dMasterShade,
  pickLang,
} from '../api/enums'
import type { Lang } from '../i18n/translations'
import { FdiOdontogram } from './FdiOdontogram'
import { parseOdontogramState, serializeOdontogramState, type OdontogramState } from './odontogramState'
import { Button } from './ui/Button'
import { Field } from './ui/Field'
import { Modal } from './ui/Modal'

interface DoctorClinicOption {
  id: string
  name: string
  city: string
  address: string
  isDefault: boolean
}

interface DoctorOption {
  id: string
  code?: string | null
  fullNameAr: string
  phone: string
  defaultClinicAddress?: string | null
  clinics: DoctorClinicOption[]
}

interface LabServiceOption {
  id: string
  nameAr: string
  nameEn: string
  defaultPrice: number
  isMockupService: boolean
}

export interface EditableCaseDetail {
  id: string
  caseNumber: string
  doctorId: string
  clinicId?: string | null
  patientName: string
  impressionMode?: number
  pickupAddress: string
  dueDateUtc: string
  isUrgent: boolean
  isMockup: boolean
  notes: string
  discountAmount?: number | null
  advanceDepositAmount?: number | null
  invoiceId?: string | null
  invoiceNumber?: string | null
  items: {
    id: string
    labServiceId?: string
    serviceNameAr: string
    serviceNameEn: string
    toothNumbersCsv: string
    unitCount: number
    shade: string
    shadeNotes?: string | null
    odontogramJson?: string | null
  }[]
}

export function EditCaseModal({
  lang,
  detail,
  onClose,
  onSaved,
}: {
  lang: Lang
  detail: EditableCaseDetail
  onClose: () => void
  onSaved: () => void
}) {
  const ar = lang === 'ar'
  const isInvoiced = Boolean(detail.invoiceId)
  const primaryItem = detail.items[0]
  // The API hides money from users without price access.
  const canSeeMoney = detail.discountAmount != null

  const [doctorId, setDoctorId] = useState(detail.doctorId)
  const [clinicId, setClinicId] = useState(detail.clinicId ?? '')
  const [patientName, setPatientName] = useState(detail.patientName)
  const [pickupAddress, setPickupAddress] = useState(detail.pickupAddress ?? '')
  const [dueDate, setDueDate] = useState(() => fmtDate(detail.dueDateUtc))
  const [impressionMode, setImpressionMode] = useState(detail.impressionMode ?? 0)
  const [isUrgent, setIsUrgent] = useState(detail.isUrgent)
  const [notes, setNotes] = useState(detail.notes ?? '')
  const [discountAmount, setDiscountAmount] = useState(String(detail.discountAmount ?? 0))
  const [advanceDepositAmount, setAdvanceDepositAmount] = useState(String(detail.advanceDepositAmount ?? 0))
  const [serviceId, setServiceId] = useState(primaryItem?.labServiceId ?? '')
  const initialShade = primaryItem?.shade || 'A2'
  const [shadeSystem, setShadeSystem] = useState<'classical' | '3d-master'>(() =>
    isVita3dMasterShade(initialShade) ? '3d-master' : 'classical',
  )
  const [shade, setShade] = useState(initialShade)
  const [odontogramState, setOdontogramState] = useState<OdontogramState>(() =>
    parseOdontogramState(primaryItem?.odontogramJson, primaryItem?.toothNumbersCsv),
  )
  const [selectedTeeth, setSelectedTeeth] = useState<string[]>(() =>
    (primaryItem?.toothNumbersCsv ?? '')
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  )
  const [error, setError] = useState<string | null>(null)

  const doctorsQuery = useQuery({
    queryKey: ['doctors-select'],
    queryFn: () => authedJson<{ items: DoctorOption[] }>('/api/v1/doctors?pageSize=100'),
  })
  const servicesQuery = useQuery({
    queryKey: ['lab-services'],
    queryFn: () => authedJson<LabServiceOption[]>('/api/v1/lab/services'),
  })

  const doctors = useMemo(() => doctorsQuery.data?.items ?? [], [doctorsQuery.data])
  const services = useMemo(() => servicesQuery.data ?? [], [servicesQuery.data])
  const selectedDoctor = doctors.find((d) => d.id === doctorId)
  const clinics = selectedDoctor?.clinics ?? []
  const [initialItemKey] = useState(() =>
    JSON.stringify([primaryItem?.labServiceId ?? '', selectedTeeth, shade, serializeOdontogramState(odontogramState)]),
  )
  const resolvedServiceId = serviceId || primaryItem?.labServiceId || services[0]?.id || ''

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!patientName.trim()) {
        throw new Error(ar ? 'اسم المريض مطلوب' : 'Patient name is required')
      }
      if (!isInvoiced && selectedTeeth.length === 0) {
        throw new Error(ar ? 'حدد سناً واحداً على الأقل' : 'Select at least one tooth')
      }
      const odontogramJson = serializeOdontogramState(odontogramState)
      // Restorations are only sent when they were edited, so fixing a name or date never touches them.
      const itemsChanged =
        JSON.stringify([resolvedServiceId, selectedTeeth, shade, odontogramJson]) !== initialItemKey
      return authedJson(`/api/v1/cases/${detail.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          doctorId: isInvoiced ? null : doctorId,
          clinicId: clinicId || null,
          patientName: patientName.trim(),
          impressionMode,
          deliveryMethod: DeliveryMethod.LabCourier,
          pickupAddress: pickupAddress.trim(),
          dueDateUtc: new Date(`${dueDate}T12:00:00Z`).toISOString(),
          isUrgent,
          notes: notes.trim(),
          discountAmount: Number(discountAmount) || 0,
          advanceDepositAmount: Number(advanceDepositAmount) || 0,
          items:
            !isInvoiced && resolvedServiceId && itemsChanged
              ? [
                  {
                    labServiceId: resolvedServiceId,
                    toothNumbersCsv: selectedTeeth.join(', '),
                    shade,
                    shadeNotes: primaryItem?.shadeNotes ?? null,
                    odontogramJson,
                  },
                  // This form edits the first restoration; the others go back unchanged.
                  ...detail.items.slice(1).map((item) => ({
                    labServiceId: item.labServiceId,
                    toothNumbersCsv: item.toothNumbersCsv,
                    shade: item.shade,
                    shadeNotes: item.shadeNotes ?? null,
                    explicitUnits: item.unitCount,
                    odontogramJson: item.odontogramJson ?? null,
                  })),
                ]
              : null,
        }),
      })
    },
    onSuccess: () => onSaved(),
    onError: (e) => setError(e instanceof Error ? e.message : 'Update failed'),
  })

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!saveMutation.isPending}
      size="lg"
      title={
        <>
          {pickLang(lang, 'تعديل تفاصيل الحالة', 'Edit Case Details', 'Modifier le dossier')}{' '}
          <bdi dir="ltr" className="font-mono-code text-sm" style={{ color: 'var(--brand-teal-ink)' }}>
            {detail.caseNumber}
          </bdi>
        </>
      }
      footer={
        <>
          <Button onClick={onClose}>{pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}</Button>
          <Button
            variant="primary"
            loading={saveMutation.isPending}
            onClick={() => {
              setError(null)
              saveMutation.mutate()
            }}
          >
            {pickLang(lang, 'حفظ التعديلات', 'Save Changes', 'Enregistrer')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {isInvoiced && (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--semantic-warning-bg)', borderColor: 'var(--semantic-warning)', color: 'var(--semantic-warning)' }}
          >
            {pickLang(
              lang,
              `هذه الحالة مرتبطة بالفاتورة ${detail.invoiceNumber ?? ''} — يمكنك تعديل بيانات المريض والملاحظات والعنوان وموعد التسليم، بينما تعديل الدكتور أو الأسنان أو السعر يتطلب إلغاء الفاتورة أولاً.`,
              `This case is billed under ${detail.invoiceNumber ?? ''}. Patient/notes/address/due date can be edited, while doctor/teeth/pricing require voiding the invoice first.`,
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={pickLang(lang, 'اسم المريض', 'Patient Name')} required>
            <input
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="ui-control w-full"
            />
          </Field>

          <Field label={pickLang(lang, 'موعد التسليم', 'Due Date')}>
            <input
              type="date"
              dir="ltr"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="ui-control font-num w-full"
            />
          </Field>

          <Field label={pickLang(lang, 'الدكتور', 'Doctor')}>
            <select
              value={doctorId}
              disabled={isInvoiced}
              onChange={(e) => {
                const nextId = e.target.value
                setDoctorId(nextId)
                const doc = doctors.find((d) => d.id === nextId)
                const def = doc?.clinics?.find((c) => c.isDefault) ?? doc?.clinics?.[0]
                setClinicId(def?.id ?? '')
                setPickupAddress(def?.address ?? doc?.defaultClinicAddress ?? '')
              }}
              className="ui-control w-full disabled:opacity-55"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code ? `[${d.code}] ` : ''}{d.fullNameAr} ({d.phone})
                </option>
              ))}
            </select>
          </Field>

          <Field label={pickLang(lang, 'فرع العيادة', 'Clinic Branch')}>
            <select
              value={clinicId}
              onChange={(e) => {
                setClinicId(e.target.value)
                const br = clinics.find((c) => c.id === e.target.value)
                if (br) setPickupAddress(br.address)
              }}
              className="ui-control w-full"
            >
              <option value="">{ar ? 'بدون فرع محدد' : 'Default clinic'}</option>
              {clinics.map((cl) => (
                <option key={cl.id} value={cl.id}>
                  {cl.name} {cl.city ? `(${cl.city})` : ''}
                </option>
              ))}
            </select>
          </Field>

          <Field label={pickLang(lang, 'عنوان العيادة / الاستلام', 'Clinic Address')}>
            <input
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              className="ui-control w-full"
            />
          </Field>

          <Field label={pickLang(lang, 'طريقة الطبعة', 'Impression Mode')}>
            <select
              value={impressionMode}
              onChange={(e) => setImpressionMode(Number(e.target.value))}
              className="ui-control w-full"
            >
              {IMPRESSION_LABELS.map((imp) => (
                <option key={imp.value} value={imp.value}>
                  {ar ? imp.ar : imp.en}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
          <input
            type="checkbox"
            checked={isUrgent}
            onChange={(e) => setIsUrgent(e.target.checked)}
            className="h-4 w-4 accent-[#FF5722]"
          />
          <span>{pickLang(lang, 'حالة مستعجلة (أولوية قصوى)', 'Urgent Case')}</span>
        </label>

        {!isInvoiced && (
          <div className="space-y-3 rounded-2xl border p-3.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={pickLang(lang, 'نوع التركيبة', 'Restoration Service')}>
                <select
                  value={resolvedServiceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="ui-control w-full"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {ar ? s.nameAr : s.nameEn}
                    </option>
                  ))}
                </select>
              </Field>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                    {pickLang(lang, 'اللون (VITA)', 'Shade (VITA)')}
                  </label>
                  <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setShadeSystem('classical')
                        if (!VITA_CLASSICAL_SHADES.some((s) => s.code === shade)) setShade('A2')
                      }}
                      className="cursor-pointer rounded px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: shadeSystem === 'classical' ? 'var(--brand-teal-solid)' : 'transparent',
                        color: shadeSystem === 'classical' ? '#fff' : 'var(--ink-muted)',
                      }}
                    >
                      Classical
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShadeSystem('3d-master')
                        if (!VITA_3D_MASTER_SHADES.some((s) => s.code === shade)) setShade('2M2')
                      }}
                      className="cursor-pointer rounded px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: shadeSystem === '3d-master' ? 'var(--brand-teal-solid)' : 'transparent',
                        color: shadeSystem === '3d-master' ? '#fff' : 'var(--ink-muted)',
                      }}
                    >
                      3D-Master
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-9 w-9 shrink-0 rounded-xl border"
                    style={{ backgroundColor: VITA_SHADES.find((s) => s.code === shade)?.swatch ?? '#EFE6CE', borderColor: 'var(--border-strong)' }}
                  />
                  <select value={shade} onChange={(e) => setShade(e.target.value)} className="ui-control font-num w-full">
                    {(shadeSystem === '3d-master' ? VITA_3D_MASTER_SHADES : VITA_CLASSICAL_SHADES).map((s) => (
                      <option key={s.code} value={s.code}>{s.code}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <FdiOdontogram
              lang={lang}
              selected={selectedTeeth}
              value={odontogramState}
              onChange={(next, billed) => {
                setOdontogramState(next)
                setSelectedTeeth(billed)
              }}
            />

            {canSeeMoney && <div className="grid grid-cols-2 gap-3">
              <Field label={pickLang(lang, 'الخصم (ج.م)', 'Discount (EGP)')}>
                <input
                  type="number"
                  min={0}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="ui-control font-num w-full"
                />
              </Field>
              <Field label={pickLang(lang, 'الدفعة المقدمة (ج.م)', 'Advance Deposit (EGP)')}>
                <input
                  type="number"
                  min={0}
                  value={advanceDepositAmount}
                  onChange={(e) => setAdvanceDepositAmount(e.target.value)}
                  className="ui-control font-num w-full"
                />
              </Field>
            </div>}
          </div>
        )}

        <Field label={pickLang(lang, 'ملاحظات فنية للمعمل', 'Technical Notes')}>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="ui-control w-full"
          />
        </Field>

        {error && (
          <p className="rounded-xl px-3 py-2 text-xs font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
