import { useState } from 'react'
import { ROLE_LABELS, pickLang } from '../../../api/enums'
import { PencilSimple, ShieldCheck } from '../../../components/icons'
import { Card } from '../../../components/ui/Card'
import type { Lang } from '../../../i18n/translations'
import type { NewStaffInput, useLabStaff } from '../hooks/useLabStaff'
import { MIN_PASSWORD_LENGTH, STAFF_ROLE_OPTIONS, defaultPermissionsForRole, toggleCsv } from '../staffRules'
import type { StaffMemberDto } from '../types'
import { EditStaffDialog } from './EditStaffDialog'
import { PermissionsGrid } from './PermissionsGrid'
import { StageChips } from './StageChips'

const CONTROL = 'ui-control w-full'
const CONTROL_STYLE = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }
const DEFAULT_ROLE = 'Technician'
const INACTIVE_OPACITY = 0.55
/** Reset codes stay valid for half an hour (set by the server). */
const RESET_CODE_MINUTES = 30

function emptyStaff(): NewStaffInput {
  return {
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: DEFAULT_ROLE,
    specialty: '',
    allowedStagesCsv: 'Layering,Glazing',
    allowedCategoriesCsv: '',
    permissions: defaultPermissionsForRole(DEFAULT_ROLE),
  }
}

function AddStaffForm({ lang, staff }: { lang: Lang; staff: ReturnType<typeof useLabStaff> }) {
  const [form, setForm] = useState(emptyStaff)
  const set = (patch: Partial<NewStaffInput>) => setForm((prev) => ({ ...prev, ...patch }))
  const ready = form.fullName.trim() && form.email.trim() && form.password.length >= MIN_PASSWORD_LENGTH
  const labels = {
    name: pickLang(lang, 'الاسم الكامل *', 'Full Name *'),
    email: pickLang(lang, 'البريد الإلكتروني *', 'Email *'),
    phone: pickLang(lang, 'الهاتف', 'Phone'),
    password: pickLang(lang, `كلمة المرور * (${MIN_PASSWORD_LENGTH} حروف على الأقل)`, `Password * (min ${MIN_PASSWORD_LENGTH})`),
    role: pickLang(lang, 'الدور', 'Role'),
    specialty: pickLang(lang, 'التخصص (مثال: فني بورسلين وإيماكس / فني CAD/CAM)', 'Specialty label (e.g., Porcelain Specialist)'),
    categories: pickLang(lang, 'فئات التركيبات المسموحة مفصولة بفاصلة (مثال: بورسلين,إيماكس) — اتركه فارغاً للكل', 'Allowed restoration categories CSV (blank = all)'),
  }

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center gap-2">
        <ShieldCheck size={18} style={{ color: 'var(--brand-teal-ink)' }} />
        <h3 className="text-xs font-bold">{pickLang(lang, 'إضافة فني / مسئول توزيع حالات / مدير / محاسب وتخصيص صلاحياته', 'Add Staff / Technician & Configure Permissions')}</h3>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
        <input value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} placeholder={labels.name} aria-label={labels.name} className={CONTROL} style={CONTROL_STYLE} />
        <input type="email" dir="ltr" value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder={labels.email} aria-label={labels.email} className={CONTROL} style={CONTROL_STYLE} />
        <input dir="ltr" inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder={labels.phone} aria-label={labels.phone} className={CONTROL} style={CONTROL_STYLE} />
        <input type="password" dir="ltr" autoComplete="new-password" value={form.password} onChange={(e) => set({ password: e.target.value })} placeholder={labels.password} aria-label={labels.password} className={CONTROL} style={CONTROL_STYLE} />
        <select value={form.role} onChange={(e) => set({ role: e.target.value, permissions: defaultPermissionsForRole(e.target.value) })} aria-label={labels.role} className={CONTROL} style={CONTROL_STYLE}>
          {STAFF_ROLE_OPTIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {pickLang(lang, r.ar, r.en)}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!ready || staff.add.isPending}
          onClick={() => staff.add.mutate(form, { onSuccess: () => setForm(emptyStaff()) })}
          className="btn-coral cursor-pointer rounded-xl py-2 text-xs font-bold disabled:opacity-50"
        >
          {pickLang(lang, '+ إنشاء الحساب', '+ Create Account')}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <input value={form.specialty} onChange={(e) => set({ specialty: e.target.value })} placeholder={labels.specialty} aria-label={labels.specialty} className={CONTROL} style={CONTROL_STYLE} />
        <input value={form.allowedCategoriesCsv} onChange={(e) => set({ allowedCategoriesCsv: e.target.value })} placeholder={labels.categories} aria-label={labels.categories} className={CONTROL} style={CONTROL_STYLE} />
      </div>

      <StageChips
        lang={lang}
        label={pickLang(lang, 'المراحل المسموحة للفني:', 'Allowed Stages:')}
        valueCsv={form.allowedStagesCsv}
        onToggle={(code) => set({ allowedStagesCsv: toggleCsv(form.allowedStagesCsv, code) })}
      />
      <PermissionsGrid lang={lang} value={form.permissions} onChange={(permissions) => set({ permissions })} />
    </Card>
  )
}

function ScopeBadges({ lang, member }: { lang: Lang; member: StaffMemberDto }) {
  return (
    <div className="flex flex-wrap gap-1 text-[10px]">
      {member.permissions?.onlyAssignedCases ? (
        <span className="rounded-md px-1.5 py-0.5 font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
          {pickLang(lang, 'حالاته المعيّنة فقط', 'Assigned Only')}
        </span>
      ) : (
        <span className="rounded-md px-1.5 py-0.5 font-semibold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
          {pickLang(lang, 'كل حالات المعمل', 'All Cases')}
        </span>
      )}
      {member.allowedStagesCsv && (
        <span className="font-mono-code rounded-md px-1.5 py-0.5" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--ink-muted)' }}>
          {member.allowedStagesCsv}
        </span>
      )}
      {member.allowedCategoriesCsv && (
        <span className="rounded-md px-1.5 py-0.5 font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
          {member.allowedCategoriesCsv}
        </span>
      )}
    </div>
  )
}

function StaffTable({ lang, staff, onEdit }: { lang: Lang; staff: ReturnType<typeof useLabStaff>; onEdit: (member: StaffMemberDto) => void }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'الاسم والتخصص', 'Name & Specialty')}</th>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'البريد', 'Email')}</th>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'الدور', 'Role')}</th>
              <th className="px-4 py-2.5 text-start">{pickLang(lang, 'نطاق الظهور والمراحل', 'Scope & Stages')}</th>
              <th className="px-4 py-2.5 text-end">{pickLang(lang, 'تعديل الصلاحيات', 'Permissions')}</th>
            </tr>
          </thead>
          <tbody>
            {staff.isStaffLoading && (
              <tr>
                <td colSpan={5} role="status" className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'جاري تحميل فريق المعمل...', 'Loading the lab team...')}
                </td>
              </tr>
            )}
            {staff.staff.map((u) => {
              const roleLabel = ROLE_LABELS[u.role]
              return (
                <tr key={u.id} className="border-b" style={{ borderColor: 'var(--border-hairline)', opacity: u.isActive ? 1 : INACTIVE_OPACITY }}>
                  <td className="px-4 py-2.5">
                    <p className="font-bold">{u.fullName}</p>
                    {u.specialtyLabel && (
                      <p className="text-[10px]" style={{ color: 'var(--brand-teal-ink)' }}>
                        {u.specialtyLabel}
                      </p>
                    )}
                  </td>
                  <td className="font-mono-code px-4 py-2.5">{u.email}</td>
                  <td className="px-4 py-2.5">
                    <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                      {roleLabel ? pickLang(lang, roleLabel.ar, roleLabel.en) : u.role}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <ScopeBadges lang={lang} member={u} />
                  </td>
                  <td className="px-4 py-2.5 text-end">
                    {u.role !== 'LabOwner' && (
                      <button
                        type="button"
                        onClick={() => onEdit(u)}
                        aria-label={pickLang(lang, `تعديل صلاحيات ${u.fullName}`, `Edit permissions of ${u.fullName}`)}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      >
                        <PencilSimple size={13} style={{ color: 'var(--brand-teal-ink)' }} />
                        {pickLang(lang, 'تعديل الصلاحيات', 'Edit')}
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function ResetRequestsCard({ lang, staff }: { lang: Lang; staff: ReturnType<typeof useLabStaff> }) {
  const code = staff.issuedCode
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div>
        <h3 className="text-sm font-bold">{pickLang(lang, 'طلبات استعادة كلمة مرور الفريق (كود مؤقت 6 أرقام)', 'Staff Password Reset Requests')}</h3>
        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(
            lang,
            `لو نسي أي فني أو موظف كلمة المرور، يظهر طلبه هنا وتقدر تصدر له كود استعادة مؤقت (صالح ${RESET_CODE_MINUTES} دقيقة ولمرة واحدة).`,
            `Issue a ${RESET_CODE_MINUTES}-min 6-digit one-time reset code when lab staff forget their password.`,
          )}
        </p>
      </div>
      {code && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/40 bg-success-tint p-3 text-xs">
          <div>
            <p className="font-bold text-success">
              {code.userFullName} ({code.email})
            </p>
            <bdi dir="ltr" className="font-mono-code text-xl font-black tracking-[0.25em] text-success">
              {code.oneTimeCode}
            </bdi>
          </div>
          <button type="button" onClick={() => void navigator.clipboard.writeText(code.oneTimeCode)} className="btn-coral cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold">
            {pickLang(lang, 'نسخ الكود', 'Copy Code')}
          </button>
        </div>
      )}
      {staff.requests.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          {pickLang(lang, 'لا توجد طلبات استعادة كلمة مرور للفريق حالياً.', 'No staff password reset requests.')}
        </p>
      ) : (
        <ul className="space-y-2">
          {staff.requests.map((req) => (
            <li
              key={req.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
            >
              <div>
                <span className="font-bold">{req.userFullName}</span>{' '}
                <bdi dir="ltr" className="font-mono-code text-[11px]" style={{ color: 'var(--brand-teal-ink)' }}>
                  ({req.email})
                </bdi>
                <span className="ms-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  · {req.requestedPhone}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-slate-500/15 px-2 py-0.5 text-[10px] font-bold">{req.status}</span>
                {(req.status === 'PendingApproval' || req.status === 'CodeIssued') && (
                  <button
                    type="button"
                    disabled={staff.issueCode.isPending}
                    onClick={() => staff.issueCode.mutate(req.id)}
                    aria-label={pickLang(lang, `إصدار كود لـ ${req.userFullName}`, `Issue a code for ${req.userFullName}`)}
                    className="btn-coral cursor-pointer rounded-lg px-3 py-1 text-[11px] font-bold disabled:opacity-60"
                  >
                    {pickLang(lang, 'إصدار كود', 'Issue Code')}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** User accounts, their roles and permissions, and password-reset requests. Owner only. */
export function StaffTab({ lang, staff }: { lang: Lang; staff: ReturnType<typeof useLabStaff> }) {
  const [editing, setEditing] = useState<StaffMemberDto | null>(null)
  return (
    <div className="space-y-4">
      <AddStaffForm lang={lang} staff={staff} />
      <StaffTable lang={lang} staff={staff} onEdit={setEditing} />
      <ResetRequestsCard lang={lang} staff={staff} />
      {editing && <EditStaffDialog key={editing.id} lang={lang} member={editing} staff={staff} onClose={() => setEditing(null)} />}
    </div>
  )
}
