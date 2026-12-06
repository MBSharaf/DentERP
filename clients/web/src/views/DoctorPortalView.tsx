import { SignOut, Tooth } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { CaseDesignsPanel, DesignStatus } from '../components/CaseDesignsPanel'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

const MIN_PASSWORD_LENGTH = 8
const PAGE_SIZE = 50

interface PortalCase {
  id: string
  caseNumber: string
  patientName: string
  status: number
  receivedAtUtc: string
  dueDateUtc?: string | null
  pendingDesigns: number
  latestDesignStatus?: number | null
}

interface PagedPortalCases {
  items: PortalCase[]
  totalCount: number
}

const inputCls = 'w-full rounded-xl border px-3 py-2.5 text-sm outline-none'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }

function fmtDate(iso: string, lang: Lang) {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium' })
}

/** First sign-in: the doctor must replace the password the lab gave them. */
function ChangePasswordGate({ lang, onDone }: { lang: Lang; onDone: () => Promise<void> }) {
  const ar = lang === 'ar'
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (next !== confirm) {
      setError(ar ? 'كلمتا السر مش متطابقتين' : 'Passwords do not match')
      return
    }
    setBusy(true)
    try {
      await authedJson('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      })
      await onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="card-surface mx-auto max-w-md space-y-3 rounded-2xl p-6">
      <h2 className="text-lg font-black">{ar ? 'غيّر كلمة السر' : 'Change your password'}</h2>
      <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
        {ar ? 'دي أول مرة تدخل. اختار كلمة سر خاصة بيك قبل ما تكمل.' : 'First sign-in: choose your own password to continue.'}
      </p>
      <input type="password" required placeholder={ar ? 'كلمة السر الحالية' : 'Current password'} value={current} onChange={(e) => setCurrent(e.target.value)} className={inputCls} style={inputStyle} />
      <input type="password" required minLength={MIN_PASSWORD_LENGTH} placeholder={ar ? 'كلمة السر الجديدة' : 'New password'} value={next} onChange={(e) => setNext(e.target.value)} className={inputCls} style={inputStyle} />
      <input type="password" required placeholder={ar ? 'تأكيد كلمة السر' : 'Confirm password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputCls} style={inputStyle} />
      {error && <p className="text-xs font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>{error}</p>}
      <button type="submit" disabled={busy} className="btn-coral w-full cursor-pointer rounded-xl py-2.5 text-sm font-bold disabled:opacity-50">
        {ar ? 'حفظ' : 'Save'}
      </button>
    </form>
  )
}

function CaseCard({ c, lang, open, onToggle }: { c: PortalCase; lang: Lang; open: boolean; onToggle: () => void }) {
  const ar = lang === 'ar'
  const awaiting = c.pendingDesigns > 0
  return (
    <li className="card-surface rounded-2xl p-4">
      <button type="button" onClick={onToggle} className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 text-start">
        <div>
          <div className="text-sm font-black" dir="ltr">{c.caseNumber}</div>
          <div className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
            {c.patientName} · {fmtDate(c.receivedAtUtc, lang)}
          </div>
        </div>
        {awaiting && (
          <span className="rounded-lg px-2 py-1 text-[11px] font-bold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
            {ar ? `${c.pendingDesigns} تصميم مستني ردك` : `${c.pendingDesigns} design(s) awaiting you`}
          </span>
        )}
        {!awaiting && c.latestDesignStatus === DesignStatus.Approved && (
          <span className="rounded-lg px-2 py-1 text-[11px] font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
            {ar ? 'التصميم مقبول' : 'Design approved'}
          </span>
        )}
      </button>
      {open && (
        <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <CaseDesignsPanel
            lang={lang}
            uploadLabel={ar ? 'ابعت ملف للمعمل' : 'Send a file to the lab'}
            endpoints={{
              list: `/api/v1/portal/cases/${c.id}/designs`,
              upload: `/api/v1/portal/cases/${c.id}/designs`,
              download: (id) => `/api/v1/portal/designs/${id}/download`,
              approve: (id) => `/api/v1/portal/designs/${id}/approve`,
              reject: (id) => `/api/v1/portal/designs/${id}/reject`,
            }}
          />
        </div>
      )}
    </li>
  )
}

/** The whole app for a Doctor-role user: their own cases and the lab's designs, nothing else. */
export default function DoctorPortalView({ lang, onToggleLang }: { lang: Lang; onToggleLang: () => void }) {
  const ar = lang === 'ar'
  const { user, logout, refreshMe } = useAuth()
  const [openCaseId, setOpenCaseId] = useState<string | null>(null)
  const mustChange = Boolean(user?.mustChangePassword)

  const casesQuery = useQuery({
    queryKey: ['portal-cases'],
    queryFn: () => authedJson<PagedPortalCases>(`/api/v1/portal/cases?page=1&pageSize=${PAGE_SIZE}`),
    enabled: !mustChange,
  })
  const cases = casesQuery.data?.items ?? []

  return (
    <div dir={ar ? 'rtl' : 'ltr'} className="min-h-screen" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}>
      <header className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex items-center gap-2">
          <Tooth weight="duotone" size={24} style={{ color: 'var(--brand-teal-ink)' }} />
          <div>
            <div className="text-sm font-black">{ar ? user?.labNameAr : user?.labNameEn ?? user?.labNameAr}</div>
            <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {ar ? 'بوابة الدكتور' : 'Doctor portal'} · {user?.fullName}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onToggleLang} className="btn-surface cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold">
            {ar ? 'EN' : 'ع'}
          </button>
          <button type="button" onClick={() => void logout()} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold">
            <SignOut size={14} /> {ar ? 'خروج' : 'Sign out'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 p-4">
        {mustChange && <ChangePasswordGate lang={lang} onDone={refreshMe} />}
        {!mustChange && (
          <>
            <h1 className="text-lg font-black">{ar ? 'حالاتي' : 'My cases'}</h1>
            {casesQuery.isLoading && <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>{ar ? 'جاري التحميل…' : 'Loading…'}</p>}
            {!casesQuery.isLoading && cases.length === 0 && (
              <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>{ar ? 'مفيش حالات لسه.' : 'No cases yet.'}</p>
            )}
            <ul className="space-y-3">
              {cases.map((c) => (
                <CaseCard key={c.id} c={c} lang={lang} open={openCaseId === c.id} onToggle={() => setOpenCaseId(openCaseId === c.id ? null : c.id)} />
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  )
}
