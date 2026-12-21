import { useState } from 'react'
import { pickLang } from '../../../api/enums'
import { Plus } from '../../../components/icons'
import { Button } from '../../../components/ui/Button'
import { Field } from '../../../components/ui/Field'
import { Modal } from '../../../components/ui/Modal'
import type { Lang } from '../../../i18n/translations'
import { useAddService, useAddStage, type NewStageInput } from '../hooks/useQuickAdd'
import { DEFAULT_SERVICE_CATEGORY, DEFAULT_STAGE_COLOR, STAGE_COLOR_PRESETS } from '../intake'
import type { LabProductionStageDto, LabServiceDto } from '../types'
import { DialogError } from '../../../components/ui/DialogError'

const EMPTY_STAGE: NewStageInput = { nameAr: '', nameEn: '', colorHex: DEFAULT_STAGE_COLOR }

interface QuickAddStageDialogProps {
  lang: Lang
  open: boolean
  onClose: () => void
  onCreated: (stage: LabProductionStageDto) => void
}

/** A custom production stage for the whole lab; it also appears on the production board. */
export function QuickAddStageDialog({ lang, open, onClose, onCreated }: QuickAddStageDialogProps) {
  const [form, setForm] = useState(EMPTY_STAGE)
  const set = (patch: Partial<NewStageInput>) => setForm((prev) => ({ ...prev, ...patch }))
  const add = useAddStage((stage) => {
    onCreated(stage)
    setForm(EMPTY_STAGE)
    onClose()
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!add.isPending}
      size="sm"
      title={pickLang(lang, 'إضافة مرحلة تصنيع جديدة للمعمل', 'Add a custom production stage', 'Ajouter une étape de fabrication')}
      footer={
        <>
          <Button onClick={onClose}>{pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}</Button>
          <Button variant="primary" icon={Plus} loading={add.isPending} disabled={!form.nameAr.trim()} onClick={() => add.mutate(form)}>
            {pickLang(lang, 'حفظ وإضافة لخط الإنتاج', 'Save & add to board', 'Enregistrer')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(
            lang,
            'ستُحفظ المرحلة في قاعدة بيانات معملك وتظهر تلقائياً في نموذج الحالات الجديدة وفي خط إنتاج المراحل (Kanban).',
            'This stage is saved for your lab and appears automatically in New Case intake and on the Production Board.',
            'Cette étape est enregistrée pour votre laboratoire et apparaît automatiquement dans le tableau de production.',
          )}
        </p>
        <DialogError error={add.error} fallback={pickLang(lang, 'تعذر حفظ المرحلة', 'Could not save the stage')} />
        <Field label={pickLang(lang, 'اسم المرحلة (بالعربي)', 'Stage name (Arabic)', 'Nom de l’étape')} required>
          <input
            autoFocus
            value={form.nameAr}
            onChange={(e) => set({ nameAr: e.target.value })}
            placeholder={pickLang(lang, 'مثال: التلبيد / الصب / البروفة / التلميع', 'e.g. Sintering, Casting, Polishing')}
            className="ui-control w-full"
          />
        </Field>
        <Field label={pickLang(lang, 'الاسم بالإنجليزية (اختياري)', 'English name (optional)', 'Nom anglais (optionnel)')}>
          <input dir="ltr" value={form.nameEn} onChange={(e) => set({ nameEn: e.target.value })} placeholder="e.g. Sintering" className="ui-control w-full" />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
            {pickLang(lang, 'لون المرحلة في خط الإنتاج', 'Board column color', 'Couleur')}
          </legend>
          <div className="flex flex-wrap gap-2">
            {STAGE_COLOR_PRESETS.map((hex) => {
              const isOn = form.colorHex === hex
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => set({ colorHex: hex })}
                  aria-label={hex}
                  aria-pressed={isOn}
                  className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-transform ${isOn ? 'scale-110' : ''}`}
                  style={{ backgroundColor: hex, borderColor: isOn ? 'var(--ink-primary)' : 'transparent' }}
                />
              )
            })}
          </div>
        </fieldset>
      </div>
    </Modal>
  )
}

interface QuickAddServiceDialogProps {
  lang: Lang
  open: boolean
  onClose: () => void
  onCreated: (service: LabServiceDto) => void
}

/** A new restoration type in the lab catalog; saving selects it for this case. */
export function QuickAddServiceDialog({ lang, open, onClose, onCreated }: QuickAddServiceDialogProps) {
  const ar = lang === 'ar'
  const [name, setName] = useState('')
  const [category, setCategory] = useState(DEFAULT_SERVICE_CATEGORY)
  const [price, setPrice] = useState('')
  const add = useAddService((service) => {
    onCreated(service)
    setName('')
    setPrice('')
    onClose()
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!add.isPending}
      size="sm"
      title={ar ? 'إضافة نوع تركيبة جديد' : 'Add a restoration type'}
      footer={
        <>
          <Button onClick={onClose}>{ar ? 'إلغاء' : 'Cancel'}</Button>
          <Button variant="primary" loading={add.isPending} disabled={!name.trim() || !Number(price)} onClick={() => add.mutate({ name, category, price: Number(price) })}>
            {ar ? 'إضافة للكتالوج واختيارها' : 'Add and select'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <DialogError error={add.error} fallback={ar ? 'تعذر حفظ نوع التركيبة' : 'Could not save the restoration type'} />
        <Field label={ar ? 'اسم التركيبة' : 'Restoration name'} required>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={ar ? 'مثال: زيركون ألماني متعدد الطبقات' : 'e.g. Multilayer zirconia'} className="ui-control w-full" />
        </Field>
        <Field label={ar ? 'التصنيف' : 'Category'}>
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder={ar ? 'بورسلين، زيركون، إيماكس، متحرك' : 'Porcelain, zirconia, e.max…'} className="ui-control w-full" />
        </Field>
        <Field label={ar ? 'السعر الافتراضي للوحدة (ج.م)' : 'Unit price (EGP)'} required>
          <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className="ui-control font-num w-full" />
        </Field>
      </div>
    </Modal>
  )
}
