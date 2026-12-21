import { UserCircle } from '../../../components/icons'
import { useAuth } from '../../../context/useAuth'
import type { Lang } from '../../../i18n/translations'

interface TechnicianWorkspaceBannerProps {
  lang: Lang
  remakeCount: number
  onToggleRemakes: () => void
}

/** Tells a technician that the list shows only their own cases, with a shortcut to their remakes. */
export function TechnicianWorkspaceBanner({ lang, remakeCount, onToggleRemakes }: TechnicianWorkspaceBannerProps) {
  const { user } = useAuth()
  const specialty = user?.specialtyLabel ? ` (${user.specialtyLabel})` : ''

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs"
      style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
    >
      <div className="flex items-center gap-2">
        <UserCircle size={20} />
        <div>
          <p className="font-bold">
            {lang === 'ar' ? `مساحة عمل الفني: ${user?.fullName}${specialty}` : `Technician Workspace: ${user?.fullName}${specialty}`}
          </p>
          <p className="text-[11px] opacity-85">
            {lang === 'ar'
              ? 'تظهر لك هنا الحالات المعيّنة لك فقط حسب تخصصك — افتح أي حالة واضغط "إنهاء المرحلة" فور الانتهاء.'
              : 'Showing only cases assigned to you for your specialty — open any case and click Complete Stage when done.'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {remakeCount > 0 && (
          <button
            type="button"
            onClick={onToggleRemakes}
            className="cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold text-white shadow-xs"
            style={{ backgroundColor: 'var(--accent-coral)' }}
          >
            ⚡ {lang === 'ar' ? `لديك ${remakeCount} حالة Remake (اضغط للعرض)` : `${remakeCount} Remake(s) Assigned`}
          </button>
        )}
        {user?.allowedCategoriesCsv && (
          <span className="rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold text-[#303841]">
            {lang === 'ar' ? `التخصص: ${user.allowedCategoriesCsv}` : `Specialty: ${user.allowedCategoriesCsv}`}
          </span>
        )}
      </div>
    </div>
  )
}
