import { pickLang } from '../../api/enums'
import { ShadePicker } from '../../features/new-case/components/ShadePicker'
import type { Lang } from '../../i18n/translations'
import { ToothChart } from '../odontogram/ToothChart'
import type { ChartService } from '../odontogram/ToothJobDialog'
import { Field } from '../ui/Field'
import type { useRestorationsEdit } from './useRestorationsEdit'

interface RestorationsEditorProps {
  lang: Lang
  services: ChartService[]
  isMockup: boolean
  edit: ReturnType<typeof useRestorationsEdit>
}

/** The same steps as registering a case: the case's type and shade, then the tooth chart. */
export function RestorationsEditor({ lang, services, isMockup, edit }: RestorationsEditorProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={pickLang(lang, 'نوع التركيبة', 'Restoration Service')}>
          <select value={edit.defaults.serviceId} onChange={(e) => edit.setServiceId(e.target.value)} className="ui-control w-full">
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {pickLang(lang, s.nameAr, s.nameEn)}
              </option>
            ))}
          </select>
        </Field>
        <ShadePicker lang={lang} system={edit.shadeSystem} shade={edit.defaults.shade} onChange={edit.setShade} />
      </div>
      <ToothChart lang={lang} chart={edit.chart} onChange={edit.setChart} services={services} defaults={edit.defaults} hideService={isMockup} />
    </>
  )
}
