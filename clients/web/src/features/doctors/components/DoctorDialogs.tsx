import { useState } from 'react'
import { pickLang } from '../../../api/enums'
import { Button } from '../../../components/ui/Button'
import { DialogError } from '../../../components/ui/DialogError'
import { Field } from '../../../components/ui/Field'
import { Modal } from '../../../components/ui/Modal'
import type { Lang } from '../../../i18n/translations'
import { DEFAULT_GOVERNORATE, type DoctorEditInput, type NewDoctorInput } from '../hooks/useDoctorMutations'
import type { DoctorDetailDto } from '../types'

const EMPTY_DOCTOR: NewDoctorInput = { code: '', nameAr: '', phone: '', clinicName: '', governorate: DEFAULT_GOVERNORATE, city: '', address: '' }

interface AddDoctorDialogProps {
  lang: Lang
  isSaving: boolean
  error: unknown
  onClose: () => void
  onSave: (input: NewDoctorInput) => void
}

/** A new doctor with their main clinic. Mounted only while open, so it always starts empty. */
export function AddDoctorDialog({ lang, isSaving, error, onClose, onSave }: AddDoctorDialogProps) {
  const [form, setForm] = useState(EMPTY_DOCTOR)
  const set = (patch: Partial<NewDoctorInput>) => setForm((prev) => ({ ...prev, ...patch }))

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!isSaving}
      size="md"
      title={pickLang(lang, 'إضافة دكتور جديد', 'Add a doctor')}
      footer={
        <>
          <Button onClick={onClose}>{pickLang(lang, 'إلغاء', 'Cancel')}</Button>
          <Button variant="primary" loading={isSaving} disabled={!form.nameAr.trim() || !form.phone.trim()} onClick={() => onSave(form)}>
            {pickLang(lang, 'حفظ الدكتور والعيادة', 'Save doctor and clinic')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <DialogError error={error} fallback={pickLang(lang, 'ما قدرناش نحفظ الدكتور.', 'The doctor could not be saved.')} />
        <Field label={pickLang(lang, 'كود الدكتور (اختياري — يتولد تلقائياً لو فاضي)', 'Doctor Code (optional — auto-generated if blank)')}>
          <input dir="ltr" value={form.code} onChange={(e) => set({ code: e.target.value })} placeholder="5315 / DR-0100" className="ui-control font-mono-code w-full" />
        </Field>
        <Field label={pickLang(lang, 'اسم الدكتور', 'Doctor Name')} required>
          <input value={form.nameAr} onChange={(e) => set({ nameAr: e.target.value })} placeholder={pickLang(lang, 'مثال: د. محمد سامي', 'e.g. Dr. Mohamed Samy')} className="ui-control w-full" />
        </Field>
        <Field label={pickLang(lang, 'اسم العيادة (الفرع الرئيسي)', 'Clinic Name')}>
          <input value={form.clinicName} onChange={(e) => set({ clinicName: e.target.value })} className="ui-control w-full" />
        </Field>
        <Field label={pickLang(lang, 'رقم الهاتف', 'Phone')} required>
          <input dir="ltr" inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="01xxxxxxxxx" className="ui-control w-full" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={pickLang(lang, 'المحافظة', 'Governorate')}>
            <input value={form.governorate} onChange={(e) => set({ governorate: e.target.value })} className="ui-control w-full" />
          </Field>
          <Field label={pickLang(lang, 'المنطقة / المدينة', 'Area / City')}>
            <input value={form.city} onChange={(e) => set({ city: e.target.value })} className="ui-control w-full" />
          </Field>
        </div>
        <Field label={pickLang(lang, 'العنوان بالتفصيل', 'Detailed Address')}>
          <input value={form.address} onChange={(e) => set({ address: e.target.value })} className="ui-control w-full" />
        </Field>
      </div>
    </Modal>
  )
}

interface EditDoctorDialogProps {
  lang: Lang
  doctor: DoctorDetailDto
  isSaving: boolean
  error: unknown
  onClose: () => void
  onSave: (input: DoctorEditInput) => void
}

/** Code, name, phone and WhatsApp of an existing doctor. Mounted only while open, from the doctor's current data. */
export function EditDoctorDialog({ lang, doctor, isSaving, error, onClose, onSave }: EditDoctorDialogProps) {
  const [form, setForm] = useState<DoctorEditInput>({ code: doctor.code, nameAr: doctor.fullNameAr, phone: doctor.phone, whatsApp: doctor.whatsApp ?? '' })
  const set = (patch: Partial<DoctorEditInput>) => setForm((prev) => ({ ...prev, ...patch }))

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!isSaving}
      size="sm"
      title={pickLang(lang, 'تعديل كود وبيانات الدكتور', 'Edit Doctor Code & Info')}
      footer={
        <>
          <Button onClick={onClose}>{pickLang(lang, 'إلغاء', 'Cancel')}</Button>
          <Button variant="primary" loading={isSaving} disabled={!form.nameAr.trim() || !form.phone.trim()} onClick={() => onSave(form)}>
            {pickLang(lang, 'حفظ التعديلات', 'Save Changes', 'Enregistrer')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <DialogError error={error} fallback={pickLang(lang, 'ما قدرناش نحفظ التعديلات.', 'The changes could not be saved.')} />
        <Field label={pickLang(lang, 'كود الدكتور', 'Doctor Code')}>
          <input dir="ltr" value={form.code} onChange={(e) => set({ code: e.target.value })} className="ui-control font-mono-code w-full" />
        </Field>
        <Field label={pickLang(lang, 'اسم الدكتور', 'Doctor Name')} required>
          <input value={form.nameAr} onChange={(e) => set({ nameAr: e.target.value })} className="ui-control w-full" />
        </Field>
        <Field label={pickLang(lang, 'رقم الهاتف', 'Phone')} required>
          <input dir="ltr" inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} className="ui-control w-full" />
        </Field>
        <Field label={pickLang(lang, 'واتساب', 'WhatsApp')}>
          <input dir="ltr" inputMode="tel" value={form.whatsApp} onChange={(e) => set({ whatsApp: e.target.value })} className="ui-control w-full" />
        </Field>
      </div>
    </Modal>
  )
}
