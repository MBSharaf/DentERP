import { Key, X } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import type { Lang } from '../i18n/translations'

const MIN_PASSWORD_LENGTH = 8

interface PortalAccessDto {
  enabled: boolean
  phone?: string | null
  userId?: string | null
  mustChangePassword: boolean
}

const LABELS = {
  enabled: { password: { ar: 'كلمة سر جديدة (لإعادة التعيين)', en: 'New password (to reset)' }, submit: { ar: 'حفظ', en: 'Save' } },
  disabled: { password: { ar: 'كلمة السر الأولى', en: 'First password' }, submit: { ar: 'تفعيل الدخول', en: 'Enable login' } },
} as const

const inputCls = 'w-full rounded-xl border px-3 py-2.5 text-sm outline-none'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }

/** Lab Owner only: give a doctor a portal login (mobile + first password) or turn it off. */
export function DoctorPortalAccess({ lang, doctorId, defaultPhone }: { lang: Lang; doctorId: string; defaultPhone: string }) {
  const ar = lang === 'ar'
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [phone, setPhone] = useState(defaultPhone)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const key = ['doctor-portal-access', doctorId]

  const accessQuery = useQuery({
    queryKey: key,
    queryFn: () => authedJson<PortalAccessDto>(`/api/v1/doctors/${doctorId}/portal-access`),
    enabled: open,
  })
  const access = accessQuery.data
  const labels = LABELS[access?.enabled ? 'enabled' : 'disabled']

  const onDone = () => {
    setError(null)
    setPassword('')
    void queryClient.invalidateQueries({ queryKey: key })
  }
  const onFail = (e: unknown) => setError(e instanceof Error ? e.message : 'Error')

  const enableMutation = useMutation({
    mutationFn: () =>
      authedJson<PortalAccessDto>(`/api/v1/doctors/${doctorId}/portal-access`, {
        method: 'POST',
        body: JSON.stringify({ phone, password }),
      }),
    onSuccess: onDone,
    onError: onFail,
  })
  const disableMutation = useMutation({
    mutationFn: () => authedJson(`/api/v1/doctors/${doctorId}/portal-access`, { method: 'DELETE' }),
    onSuccess: onDone,
    onError: onFail,
  })

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPhone(defaultPhone)
          setOpen(true)
        }}
        className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
      >
        <Key weight="duotone" size={16} />
        {ar ? 'دخول الدكتور' : 'Doctor login'}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
          <div className="card-surface w-full max-w-md space-y-3 rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">{ar ? 'بوابة الدكتور' : 'Doctor portal'}</h3>
              <button type="button" onClick={() => setOpen(false)} className="cursor-pointer" aria-label="close">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {ar
                ? 'الدكتور بيدخل برقم الموبايل وكلمة السر دي، وهيتطلب منه يغيّرها أول مرة. هيشوف حالاته بس ويقبل أو يرفض التصميمات.'
                : 'The doctor signs in with this mobile and password and must change it on first sign-in. They only see their own cases.'}
            </p>

            {access?.enabled && (
              <div className="rounded-xl px-3 py-2 text-xs font-semibold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                {ar ? 'مفعّل على رقم ' : 'Enabled for '}
                <bdi dir="ltr">{access.phone}</bdi>
                {access.mustChangePassword && (ar ? ' · لسه ما غيّرش كلمة السر' : ' · has not changed the password yet')}
              </div>
            )}

            <label className="block text-xs font-semibold">{ar ? 'رقم الموبايل' : 'Mobile'}</label>
            <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} style={inputStyle} />
            <label className="block text-xs font-semibold">
              {labels.password[lang]}
            </label>
            <input type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} style={inputStyle} />

            {error && <p className="text-xs font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>{error}</p>}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={enableMutation.isPending || password.length < MIN_PASSWORD_LENGTH || phone.trim().length === 0}
                onClick={() => enableMutation.mutate()}
                className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {labels.submit[lang]}
              </button>
              {access?.enabled && (
                <button
                  type="button"
                  disabled={disableMutation.isPending}
                  onClick={() => disableMutation.mutate()}
                  className="cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
                  style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
                >
                  {ar ? 'إيقاف الدخول' : 'Disable login'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
