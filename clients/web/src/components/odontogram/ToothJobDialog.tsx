import { useState } from 'react'
import { pickLang, VITA_3D_MASTER_SHADES, VITA_CLASSICAL_SHADES, VITA_SHADES } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Modal } from '../ui/Modal'
import type { CaseDefaults } from './caseLines'
import type { ToothJob } from './chart'
import { toothName } from './layout'
import { IMPLANT_ROLES, ROLE_GROUPS, ROLE_META, type ToothRole } from './roles'

export interface ChartService {
  id: string
  nameAr: string
  nameEn: string
}

interface ToothJobDialogProps {
  lang: Lang
  fdi: string
  /** What the tooth is now, if it is already set. */
  current: ToothJob | undefined
  /** The last tooth's settings, offered for a tooth that is not set yet. */
  suggested: ToothJob
  /** Empty when the teeth cannot have a type of their own. */
  services: ChartService[]
  defaults: CaseDefaults
  onClose: () => void
  onSave: (fdi: string, job: ToothJob, thenRepeat: boolean) => void
  onRemove: (fdi: string) => void
}

/** One tooth's window: what it is, then its restoration type, shade and implant. */
export function ToothJobDialog({ lang, fdi, current, suggested, services, defaults, onClose, onSave, onRemove }: ToothJobDialogProps) {
  const [job, setJob] = useState(current ?? suggested)
  const change = (patch: Partial<ToothJob>) => setJob((prev) => ({ ...prev, ...patch }))
  const isMade = ROLE_META[job.role].billed
  const canHaveImplant = IMPLANT_ROLES.includes(job.role)
  const nameOf = (service: ChartService | undefined) => (service ? pickLang(lang, service.nameAr, service.nameEn) : '—')
  const sameAsCase = pickLang(lang, 'زي الحالة', 'Same as the case', 'Comme le cas')

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={
        <>
          {pickLang(lang, 'سن', 'Tooth', 'Dent')} <bdi className="font-num">{fdi}</bdi>
        </>
      }
      description={toothName(fdi, lang)}
      footer={
        <>
          {current ? (
            <Button variant="ghost" className="me-auto" onClick={() => onRemove(fdi)}>
              {pickLang(lang, 'شيل السن من الحالة', 'Remove from the case', 'Retirer du cas')}
            </Button>
          ) : null}
          <Button onClick={() => onSave(fdi, job, true)}>{pickLang(lang, 'تمام، وكرر على غيره', 'OK and repeat', 'OK et répéter')}</Button>
          <Button variant="primary" onClick={() => onSave(fdi, job, false)}>
            {pickLang(lang, 'تمام', 'OK', 'OK')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {ROLE_GROUPS.map((group) => (
          <fieldset key={group.id}>
            <legend className="mb-1.5 text-xs font-semibold text-ink-secondary">{pickLang(lang, group.ar, group.en, group.fr)}</legend>
            <div className="grid grid-cols-2 gap-2">
              {group.roles.map((role) => (
                <RoleOption key={role} lang={lang} role={role} isChosen={role === job.role} onChoose={() => change({ role })} />
              ))}
            </div>
          </fieldset>
        ))}

        {/* Always shown, so the buttons do not move when the type changes. */}
        <fieldset disabled={!isMade} className="border-t border-hairline pt-4 disabled:opacity-50">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {services.length > 0 ? (
              <Field label={pickLang(lang, 'الخامة / نوع التركيبة', 'Material / restoration type', 'Matériau / type')}>
                <select className="field" value={job.serviceId ?? ''} onChange={(e) => change({ serviceId: e.target.value || undefined })}>
                  <option value="">
                    {sameAsCase}: {nameOf(services.find((s) => s.id === defaults.serviceId))}
                  </option>
                  {services
                    .filter((s) => s.id !== defaults.serviceId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {nameOf(s)}
                      </option>
                    ))}
                </select>
              </Field>
            ) : null}
            <Field label={pickLang(lang, 'لون السن', 'Tooth shade', 'Teinte')}>
              <ToothShadeSelect value={job.shade ?? ''} caseLabel={`${sameAsCase}: ${defaults.shade}`} onChange={(shade) => change({ shade: shade || undefined })} />
            </Field>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold text-ink has-disabled:cursor-default has-disabled:text-ink-muted">
              <input
                type="checkbox"
                disabled={!canHaveImplant}
                checked={canHaveImplant && Boolean(job.implant)}
                onChange={(e) => change({ implant: e.target.checked })}
                className="size-4 accent-[#3A7578]"
              />
              {pickLang(lang, 'على زرعة', 'On an implant', 'Sur implant')}
            </label>
          </div>
        </fieldset>
      </div>
    </Modal>
  )
}

function RoleOption({ lang, role, isChosen, onChoose }: { lang: Lang; role: ToothRole; isChosen: boolean; onChoose: () => void }) {
  const meta = ROLE_META[role]
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border p-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--focus-ring)]',
        isChosen ? 'border-[var(--brand-teal)] bg-[var(--bg-teal-tint)]' : 'border-hairline bg-surface hover:bg-surface-hover',
      )}
    >
      <input type="radio" name="tooth-role" className="sr-only" checked={isChosen} onChange={onChoose} />
      <span aria-hidden="true" className="mt-0.5 size-4 shrink-0 rounded-[4px]" style={{ backgroundColor: meta.color }} />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{pickLang(lang, meta.ar, meta.en, meta.fr)}</span>
        <span className="hidden text-xs text-ink-muted sm:block">{pickLang(lang, meta.hintAr, meta.hintEn, meta.hintFr)}</span>
      </span>
    </label>
  )
}

interface ToothShadeSelectProps {
  value: string
  caseLabel: string
  onChange: (shade: string) => void
}

function ToothShadeSelect({ value, caseLabel, onChange, ...field }: ToothShadeSelectProps) {
  const isListed = !value || VITA_SHADES.some((s) => s.code === value)
  return (
    <select {...field} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{caseLabel}</option>
      {isListed ? null : <option value={value}>{value}</option>}
      <optgroup label="VITA Classical">
        {VITA_CLASSICAL_SHADES.map((s) => (
          <option key={s.code} value={s.code}>
            {s.code}
          </option>
        ))}
      </optgroup>
      <optgroup label="VITA 3D-Master">
        {VITA_3D_MASTER_SHADES.map((s) => (
          <option key={s.code} value={s.code}>
            {s.code}
          </option>
        ))}
      </optgroup>
    </select>
  )
}
