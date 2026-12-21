import { useState } from 'react'
import { ROLE_LABELS, pickLang } from '../api/enums'
import { AuditLogPanel } from '../components/audit/AuditLogPanel'
import { Buildings, ClockCounterClockwise, ListBullets, UsersThree, type IconComponent } from '../components/icons'
import { Card } from '../components/ui/Card'
import { useAuth } from '../context/useAuth'
import { CatalogTab } from '../features/lab-settings/components/CatalogTab'
import { ProfileTab } from '../features/lab-settings/components/ProfileTab'
import { StaffTab } from '../features/lab-settings/components/StaffTab'
import { useLabCatalog } from '../features/lab-settings/hooks/useLabCatalog'
import { useLabProfile } from '../features/lab-settings/hooks/useLabProfile'
import { useLabStaff } from '../features/lab-settings/hooks/useLabStaff'
import type { SettingsTab } from '../features/lab-settings/types'
import { useOnValueChange } from '../hooks/useOnValueChange'
import { useTimedMessage } from '../hooks/useTimedMessage'
import type { Lang } from '../i18n/translations'

interface LabProfileViewProps {
  lang: Lang
  initialTab?: SettingsTab
}

/** Lab settings: profile and invoice branding, restoration catalog, staff and permissions, audit log. */
export function LabProfileView({ lang, initialTab }: LabProfileViewProps) {
  const { user } = useAuth()
  const isLabOwner = user?.role === 'LabOwner'
  const [tab, setTab] = useState<SettingsTab>(initialTab ?? 'profile')
  useOnValueChange(initialTab, (next) => {
    if (next) setTab(next)
  })
  const [toast, notify] = useTimedMessage()

  const profile = useLabProfile(lang, notify)
  const catalog = useLabCatalog(tab === 'catalog', lang, notify)
  const staff = useLabStaff(tab === 'staff' && isLabOwner, lang, notify)

  const tabs: [SettingsTab, IconComponent, string][] = [
    ['profile', Buildings, pickLang(lang, 'ملف المعمل ومعاينة الفاتورة', 'Lab Profile & Invoice Preview')],
    ['catalog', ListBullets, pickLang(lang, 'أنواع التركيبات والأسعار', 'Restoration Types & Prices')],
    ['staff', UsersThree, pickLang(lang, 'الفنيين والصلاحيات', 'Technicians & Permissions')],
    ['audit', ClockCounterClockwise, pickLang(lang, 'سجل الرقابة (Audit Log)', 'Audit Log')],
  ]
  const roleLabel = user ? ROLE_LABELS[user.role] : undefined

  return (
    <div className="space-y-4">
      {toast && (
        <div
          role="status"
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          {toast}
        </div>
      )}

      {user && (
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                {pickLang(lang, 'حسابي الشخصي', 'My Account')}
              </p>
              <h2 className="font-display text-base font-bold">{user.fullName}</h2>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {user.email} · {roleLabel ? pickLang(lang, roleLabel.ar, roleLabel.en) : user.role}
                {user.labNameAr ? ` · ${lang === 'ar' ? user.labNameAr : user.labNameEn || user.labNameAr}` : ''}
              </p>
            </div>
            <span className="rounded-xl px-3 py-1 text-xs font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
              {pickLang(lang, 'إعدادات المعمل والفواتير والصلاحيات', 'Lab, Invoice & Access Settings')}
            </span>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs
          .filter(([key]) => key !== 'staff' || isLabOwner)
          .map(([key, Icon, label]) => {
            const isOn = tab === key
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isOn}
                onClick={() => setTab(key)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
                style={{ background: isOn ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)', color: isOn ? 'var(--nav-active-fg)' : 'var(--ink-secondary)' }}
              >
                <Icon size={16} />
                {label}
              </button>
            )
          })}
      </div>

      {tab === 'profile' && <ProfileTab lang={lang} profile={profile} />}
      {tab === 'catalog' && <CatalogTab lang={lang} catalog={catalog} />}
      {tab === 'staff' && isLabOwner && <StaffTab lang={lang} staff={staff} />}
      {tab === 'audit' && <AuditLogPanel lang={lang} />}
    </div>
  )
}
