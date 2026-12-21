import type { UserPermissions } from '../../../api/client'
import { pickLang } from '../../../api/enums'
import type { Lang } from '../../../i18n/translations'
import { PERMISSION_LABELS } from '../staffRules'

interface PermissionsGridProps {
  lang: Lang
  value: UserPermissions
  onChange: (next: UserPermissions) => void
}

/** One checkbox per permission a lab user can have. */
export function PermissionsGrid({ lang, value, onChange }: PermissionsGridProps) {
  return (
    <fieldset className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
      <legend className="px-1 text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
        {pickLang(lang, 'صلاحيات المستخدم الدقيقة:', 'Granular User Permissions:')}
      </legend>
      <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3 lg:grid-cols-5">
        {PERMISSION_LABELS.map((p) => (
          <label key={p.key} className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
            <input type="checkbox" checked={Boolean(value[p.key])} onChange={(e) => onChange({ ...value, [p.key]: e.target.checked })} className="accent-[#3A7578]" />
            <span>{pickLang(lang, p.ar, p.en)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
