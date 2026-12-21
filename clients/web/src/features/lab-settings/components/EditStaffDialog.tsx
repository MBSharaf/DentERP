import { useState } from 'react'
import { pickLang } from '../../../api/enums'
import { Button } from '../../../components/ui/Button'
import { Field } from '../../../components/ui/Field'
import { Modal } from '../../../components/ui/Modal'
import type { Lang } from '../../../i18n/translations'
import type { useLabStaff } from '../hooks/useLabStaff'
import { MIN_PASSWORD_LENGTH, STAFF_ROLE_OPTIONS, defaultPermissionsForRole, toggleCsv } from '../staffRules'
import type { StaffMemberDto } from '../types'
import { PermissionsGrid } from './PermissionsGrid'
import { StageChips } from './StageChips'

const CONTROL = 'ui-control w-full'

interface EditStaffDialogProps {
  lang: Lang
  member: StaffMemberDto
  staff: ReturnType<typeof useLabStaff>
  onClose: () => void
}

/**
 * Role, specialty, scope and permissions of one user, plus a new password.
 * Mounted per user, so a password typed for one person never carries over to the next.
 */
export function EditStaffDialog({ lang, member, staff, onClose }: EditStaffDialogProps) {
  const [form, setForm] = useState<StaffMemberDto>(() => ({ ...member, permissions: { ...member.permissions } }))
  const [newPassword, setNewPassword] = useState('')
  const set = (patch: Partial<StaffMemberDto>) => setForm((prev) => ({ ...prev, ...patch }))

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!staff.update.isPending}
      size="lg"
      title={pickLang(lang, `تعديل صلاحيات: ${member.fullName}`, `Edit permissions: ${member.fullName}`)}
      footer={
        <>
          <Button onClick={onClose}>{pickLang(lang, 'إلغاء', 'Cancel')}</Button>
          <Button variant="primary" loading={staff.update.isPending} disabled={!form.fullName.trim()} onClick={() => staff.update.mutate(form, { onSuccess: onClose })}>
            {pickLang(lang, 'حفظ الصلاحيات', 'Save permissions')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Field label={pickLang(lang, 'الاسم', 'Full Name')} required>
            <input value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} className={CONTROL} />
          </Field>
          <Field label={pickLang(lang, 'الدور', 'Role')} hint={pickLang(lang, 'تغيير الدور بيرجّع الصلاحيات للافتراضي بتاعه.', 'Changing the role resets the permissions to its defaults.')}>
            <select value={form.role} onChange={(e) => set({ role: e.target.value, permissions: defaultPermissionsForRole(e.target.value) })} className={CONTROL}>
              {STAFF_ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {pickLang(lang, r.ar, r.en)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={pickLang(lang, 'التخصص', 'Specialty')}>
            <input value={form.specialtyLabel} onChange={(e) => set({ specialtyLabel: e.target.value })} className={CONTROL} />
          </Field>
          <Field label={pickLang(lang, 'فئات التركيبات المسموحة', 'Allowed Categories CSV')}>
            <input value={form.allowedCategoriesCsv} onChange={(e) => set({ allowedCategoriesCsv: e.target.value })} placeholder="بورسلين,إيماكس" className={CONTROL} />
          </Field>
        </div>

        <StageChips
          lang={lang}
          label={pickLang(lang, 'المراحل المسموحة:', 'Allowed Stages:')}
          valueCsv={form.allowedStagesCsv}
          onToggle={(code) => set({ allowedStagesCsv: toggleCsv(form.allowedStagesCsv, code) })}
        />

        <PermissionsGrid lang={lang} value={form.permissions} onChange={(permissions) => set({ permissions })} />

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
          <input type="checkbox" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} className="accent-[#3A7578]" />
          {pickLang(lang, 'الحساب نشط (يمكنه تسجيل الدخول)', 'Account Active')}
        </label>

        <div className="flex items-end gap-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <Field
            className="flex-1"
            label={pickLang(lang, 'كلمة مرور جديدة', 'New password')}
            hint={pickLang(lang, `${MIN_PASSWORD_LENGTH} حروف على الأقل. المستخدم هيتسجل خروجه من كل الأجهزة.`, `At least ${MIN_PASSWORD_LENGTH} characters. The user is signed out everywhere.`)}
          >
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" className={CONTROL} />
          </Field>
          <button
            type="button"
            disabled={newPassword.length < MIN_PASSWORD_LENGTH || staff.resetPassword.isPending}
            onClick={() => staff.resetPassword.mutate({ id: member.id, newPassword }, { onSuccess: () => setNewPassword('') })}
            className="btn-surface mb-5 cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
          >
            {pickLang(lang, 'تغيير كلمة المرور', 'Reset password')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
