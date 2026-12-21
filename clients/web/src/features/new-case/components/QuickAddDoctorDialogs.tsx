import { useState } from 'react'
import { pickLang } from '../../../api/enums'
import { Plus } from '../../../components/icons'
import { Button } from '../../../components/ui/Button'
import { Field } from '../../../components/ui/Field'
import { Modal } from '../../../components/ui/Modal'
import type { Lang } from '../../../i18n/translations'
import { useAddBranch, useCreateDoctor, type NewBranchInput, type NewDoctorInput } from '../hooks/useQuickAdd'
import { DEFAULT_CITY } from '../intake'
import type { DoctorClinicDto, DoctorSummary } from '../types'
import { DialogError } from '../../../components/ui/DialogError'

const EMPTY_DOCTOR: NewDoctorInput = { code: '', nameAr: '', clinicName: '', phone: '', address: '' }

interface QuickAddDoctorDialogProps {
  lang: Lang
  open: boolean
  onClose: () => void
  onCreated: (doctor: DoctorSummary, address: string) => void
}

/** New doctor with their first clinic; saving selects them in the form. */
export function QuickAddDoctorDialog({ lang, open, onClose, onCreated }: QuickAddDoctorDialogProps) {
  const ar = lang === 'ar'
  const [form, setForm] = useState(EMPTY_DOCTOR)
  const set = (patch: Partial<NewDoctorInput>) => setForm((prev) => ({ ...prev, ...patch }))
  const create = useCreateDoctor((doctor, input) => {
    onCreated(doctor, input.address.trim())
    setForm(EMPTY_DOCTOR)
    onClose()
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!create.isPending}
      size="sm"
      title={ar ? 'إضافة دكتور وعيادة جديدة' : 'Add a doctor and clinic'}
      footer={
        <>
          <Button onClick={onClose}>{ar ? 'إلغاء' : 'Cancel'}</Button>
          <Button variant="primary" icon={Plus} loading={create.isPending} disabled={!form.nameAr.trim() || !form.phone.trim()} onClick={() => create.mutate(form)}>
            {ar ? 'حفظ واختيار الدكتور' : 'Save and select'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <DialogError error={create.error} fallback={ar ? 'تعذر حفظ الدكتور' : 'Could not save the doctor'} />
        <Field label={pickLang(lang, 'كود الدكتور (اختياري — يتولد تلقائياً لو فارغ)', 'Doctor Code (optional)')}>
          <input dir="ltr" value={form.code} onChange={(e) => set({ code: e.target.value })} placeholder="DR-0105 / 5315" className="ui-control font-mono-code w-full" />
        </Field>
        <Field label={ar ? 'اسم الدكتور' : 'Doctor name'} required>
          <input value={form.nameAr} onChange={(e) => set({ nameAr: e.target.value })} placeholder={ar ? 'مثال: د. محمد علي' : 'e.g. Dr. Mohamed Ali'} className="ui-control w-full" />
        </Field>
        <Field label={ar ? 'اسم العيادة' : 'Clinic name'}>
          <input value={form.clinicName} onChange={(e) => set({ clinicName: e.target.value })} placeholder={ar ? 'مثال: عيادة سمايل — مدينة نصر' : 'e.g. Smile Clinic'} className="ui-control w-full" />
        </Field>
        <Field label={ar ? 'رقم الموبايل' : 'Mobile'} required>
          <input dir="ltr" inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="01xxxxxxxxx" className="ui-control w-full" />
        </Field>
        <Field label={ar ? 'عنوان العيادة' : 'Clinic address'}>
          <input value={form.address} onChange={(e) => set({ address: e.target.value })} className="ui-control w-full" />
        </Field>
      </div>
    </Modal>
  )
}

const EMPTY_BRANCH: NewBranchInput = { name: '', city: DEFAULT_CITY, address: '' }

interface QuickAddBranchDialogProps {
  lang: Lang
  doctorId: string
  open: boolean
  onClose: () => void
  onCreated: (branch: DoctorClinicDto) => void
}

/** Another branch for the selected doctor; saving selects it and fills its address. */
export function QuickAddBranchDialog({ lang, doctorId, open, onClose, onCreated }: QuickAddBranchDialogProps) {
  const ar = lang === 'ar'
  const [form, setForm] = useState(EMPTY_BRANCH)
  const set = (patch: Partial<NewBranchInput>) => setForm((prev) => ({ ...prev, ...patch }))
  const add = useAddBranch(doctorId, (branch) => {
    onCreated(branch)
    setForm((prev) => ({ ...prev, name: '', address: '' }))
    onClose()
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!add.isPending}
      size="sm"
      title={ar ? 'إضافة فرع عيادة للدكتور' : 'Add a clinic branch'}
      footer={
        <>
          <Button onClick={onClose}>{ar ? 'إلغاء' : 'Cancel'}</Button>
          <Button variant="primary" loading={add.isPending} disabled={!form.name.trim()} onClick={() => add.mutate(form)}>
            {ar ? 'حفظ واختيار الفرع' : 'Save and select'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <DialogError error={add.error} fallback={ar ? 'تعذر حفظ الفرع' : 'Could not save the branch'} />
        <Field label={ar ? 'اسم الفرع' : 'Branch name'} required>
          <input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={ar ? 'مثال: فرع الشيخ زايد' : 'e.g. Sheikh Zayed branch'} className="ui-control w-full" />
        </Field>
        <Field label={ar ? 'المنطقة / المدينة' : 'City / area'}>
          <input value={form.city} onChange={(e) => set({ city: e.target.value })} className="ui-control w-full" />
        </Field>
        <Field label={ar ? 'العنوان بالتفصيل' : 'Address'}>
          <input value={form.address} onChange={(e) => set({ address: e.target.value })} className="ui-control w-full" />
        </Field>
      </div>
    </Modal>
  )
}
