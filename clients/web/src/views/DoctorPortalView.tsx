import {
  ChatCircleDots,
  CheckCircle,
  ClockCountdown,
  DownloadSimple,
  Eye,
  FileText,
  ListBullets,
  MagnifyingGlass,
  PaperPlaneTilt,
  Paperclip,
  SignOut,
  SquaresFour,
  WarningCircle,
  X,
} from '../components/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState } from 'react'
import {
  authedFetch,
  authedJson,
  downloadAuthedFile,
  fetchAuthedBlobUrl,
  setPortalLinkAccessToken,
} from '../api/client'
import { CASE_STATUS_META, fmtDate, pickLang, STAGE_STATUS_META } from '../api/enums'
import { BrandMark } from '../components/BrandMark'
import { CaseDesignsPanel } from '../components/CaseDesignsPanel'
import { DesignStatus } from '../lib/caseDesignEnums'
import { PaginationBar } from '../components/PaginationBar'
import { CardGridSkeleton } from '../components/Skeleton'
import { useAuth } from '../context/useAuth'
import { useDebounce } from '../hooks/useDebounce'
import type { Lang } from '../i18n/translations'
import { pressable } from '../lib/pressable'
import { useResettablePage } from '../hooks/useResettablePage'
import { useOnValueChange } from '../hooks/useOnValueChange'

const StlViewerModal = lazy(() => import('../components/StlViewerModal').then((m) => ({ default: m.StlViewerModal })))

const MIN_PASSWORD_LENGTH = 8
const PAGE_SIZE = 20

interface PortalSettingsDto {
  showProductionTimeline: boolean
  showPatientInformation: boolean
  showDesigns: boolean
  allowFileDownloads: boolean
  allowComments: boolean
  allowModificationRequests: boolean
  allowDesignApproval: boolean
  showDeliveredCases: boolean
}

interface PortalDashboardDto {
  labNameAr: string
  labNameEn: string
  labPhone?: string | null
  labWhatsApp?: string | null
  hasLabLogo: boolean
  doctorId: string
  doctorNameAr: string
  doctorNameEn: string
  doctorPhone: string
  clinicName?: string | null
  totalCases: number
  newCases: number
  inProductionCases: number
  overdueCases: number
  waitingApprovalCases: number
  readyForDeliveryCases: number
  deliveredCases: number
  unreadMessagesCount: number
  settings: PortalSettingsDto
}

interface PortalCase {
  id: string
  caseNumber: string
  patientName: string
  status: number
  receivedAtUtc: string
  dueDateUtc?: string | null
  pendingDesigns: number
  latestDesignStatus?: number | null
  serviceNameAr?: string | null
  serviceNameEn?: string | null
  toothNumbersCsv?: string | null
  shade?: string | null
  material?: string | null
  currentStageNameAr?: string | null
  currentStageNameEn?: string | null
  isUrgent?: boolean
  isOverdue?: boolean
  progressPercent?: number
  unreadMessagesCount?: number
}

interface PagedPortalCases {
  items: PortalCase[]
  totalCount: number
}

interface PortalCaseDetailDto {
  id: string
  caseNumber: string
  patientDisplay: string
  status: number
  createdAtUtc: string
  dueDateUtc: string
  isUrgent: boolean
  isOverdue: boolean
  notes: string
  progressPercent: number
  settings: PortalSettingsDto
  items: { id: string; serviceNameAr: string; serviceNameEn: string; toothNumbersCsv: string; unitCount: number; shade: string; material?: string | null }[]
  timeline: { id: string; sortOrder: number; stageCode: string; stageNameAr: string; stageNameEn: string; stageNameFr?: string | null; departmentName?: string | null; status: number; startedAtUtc?: string | null; completedAtUtc?: string | null }[]
  attachments: { id: string; fileName: string; extension: string; contentType: string; sizeBytes: number; caption?: string | null; uploadedAtUtc: string }[]
  history: { id: string; action: string; details?: string | null; createdAtUtc: string }[]
  messages: { id: string; senderType: number; senderName: string; body: string; hasAttachment: boolean; attachmentFileName?: string | null; createdAtUtc: string }[]
}

const inputCls = 'ui-control w-full'
const inputStyle = {}

function ChangePasswordGate({ lang, onDone }: { lang: Lang; onDone: () => Promise<void> }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (next !== confirm) {
      setError(pickLang(lang, 'كلمتا السر غير متطابقتين', 'Passwords do not match', 'Les mots de passe ne correspondent pas'))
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
      <h2 className="text-lg font-black">{pickLang(lang, 'غيّر كلمة السر', 'Change your password', 'Modifier votre mot de passe')}</h2>
      <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
        {pickLang(lang, 'أول تسجيل دخول: اختر كلمة سر خاصة بك للمتابعة.', 'First sign-in: choose your own password to continue.', 'Première connexion : choisissez votre mot de passe.')}
      </p>
      <input type="password" required placeholder={pickLang(lang, 'كلمة السر الحالية', 'Current password', 'Mot de passe actuel')} value={current} onChange={(e) => setCurrent(e.target.value)} className={inputCls} style={inputStyle} />
      <input type="password" required minLength={MIN_PASSWORD_LENGTH} placeholder={pickLang(lang, 'كلمة السر الجديدة', 'New password', 'Nouveau mot de passe')} value={next} onChange={(e) => setNext(e.target.value)} className={inputCls} style={inputStyle} />
      <input type="password" required placeholder={pickLang(lang, 'تأكيد كلمة السر', 'Confirm password', 'Confirmer')} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputCls} style={inputStyle} />
      {error && <p className="text-xs font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>{error}</p>}
      <button type="submit" disabled={busy} className="btn-coral w-full cursor-pointer rounded-xl py-2.5 text-sm font-bold disabled:opacity-50">
        {pickLang(lang, 'حفظ', 'Save', 'Enregistrer')}
      </button>
    </form>
  )
}

/**
 * Mobile-First Doctor Portal supporting BOTH:
 *  1) Unique revocable link `/doctor-portal/:token` (linkToken prop)
 *  2) Authenticated Doctor mobile/password login
 */
export default function DoctorPortalView({
  lang,
  onToggleLang,
  onSelectLang,
  linkToken,
}: {
  lang: Lang
  onToggleLang: () => void
  onSelectLang?: (l: Lang) => void
  linkToken?: string
}) {
  const queryClient = useQueryClient()
  const { user, logout, refreshMe } = useAuth()
  const [linkReady, setLinkReady] = useState(!linkToken)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)

  const [bucket, setBucket] = useState<string>('all')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 280)
  const [serviceFilter, setServiceFilter] = useState('')
  const debouncedService = useDebounce(serviceFilter, 280)
  const [fromDate, setFromDate] = useState('')
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards')

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState<'overview' | 'designs' | 'messages'>('overview')
  const [msgBody, setMsgBody] = useState('')
  const [msgFile, setMsgFile] = useState<File | null>(null)
  const [viewerAtt, setViewerAtt] = useState<{ caseId: string; id: string; fileName: string; ext: string; contentType: string } | null>(null)

  // Exchange unique Doctor Portal Link token into an isolated in-memory doctor JWT
  // A new portal link starts unverified until its exchange below succeeds.
  useOnValueChange(linkToken, (token) => {
    if (!token) return
    setLinkReady(false)
    setLinkError(null)
  })

  useEffect(() => {
    if (!linkToken) return
    let cancelled = false
    void (async () => {
      try {
        const res = await authedFetch('/api/v1/portal/link/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: linkToken }),
        })
        if (!res.ok) {
          const b = (await res.json().catch(() => null)) as { detail?: string } | null
          throw new Error(b?.detail ?? '')
        }
        const data = (await res.json()) as { accessToken: string }
        if (!cancelled) {
          setPortalLinkAccessToken(data.accessToken)
          setLinkReady(true)
        }
      } catch (e) {
        // An empty message means "no server detail": the localized text is chosen at render time.
        if (!cancelled) setLinkError(e instanceof Error ? e.message : '')
      }
    })()
    return () => {
      cancelled = true
      setPortalLinkAccessToken(null)
    }
  }, [linkToken])

  const mustChange = !linkToken && Boolean(user?.mustChangePassword)
  const enabled = linkReady && !mustChange && linkError === null

  const dashQuery = useQuery({
    queryKey: ['portal-dashboard', linkToken ?? user?.userId],
    queryFn: () => authedJson<PortalDashboardDto>('/api/v1/portal/dashboard'),
    enabled,
  })

  useEffect(() => {
    if (!dashQuery.data?.hasLabLogo) return
    let revoked = false
    let url: string | null = null
    void fetchAuthedBlobUrl('/api/v1/portal/lab-logo').then((u) => {
      if (revoked && u) URL.revokeObjectURL(u)
      else {
        url = u
        setLogoUrl(u)
      }
    })
    return () => {
      revoked = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [dashQuery.data?.hasLabLogo])

  // Any change to these filters starts again from the first page.
  const [page, setPage] = useResettablePage(JSON.stringify([bucket, debouncedSearch, debouncedService, fromDate]))

  const casesQuery = useQuery({
    queryKey: ['portal-cases', page, bucket, debouncedSearch, debouncedService, fromDate, linkToken ?? user?.userId],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
      if (bucket !== 'all') qs.set('bucket', bucket)
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim())
      if (debouncedService.trim()) qs.set('service', debouncedService.trim())
      if (fromDate) qs.set('fromDate', new Date(fromDate).toISOString())
      return authedJson<PagedPortalCases>(`/api/v1/portal/cases?${qs.toString()}`)
    },
    enabled,
    placeholderData: (prev) => prev,
  })

  const detailQuery = useQuery({
    queryKey: ['portal-case-detail', selectedCaseId],
    queryFn: () => authedJson<PortalCaseDetailDto>(`/api/v1/portal/cases/${selectedCaseId}`),
    enabled: enabled && Boolean(selectedCaseId),
  })

  const sendMsgMutation = useMutation({
    mutationFn: async (vars: { text: string; attachment: File | null }) => {
      const fd = new FormData()
      fd.append('body', vars.text)
      if (vars.attachment) fd.append('attachment', vars.attachment)
      const res = await authedFetch(`/api/v1/portal/cases/${selectedCaseId}/messages`, { method: 'POST', body: fd })
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { detail?: string } | null
        throw new Error(b?.detail ?? 'Failed to send')
      }
    },
    // Optimistic UI: render the doctor's message immediately before the server responds, rollback if it fails.
    onMutate: async (vars) => {
      const key = ['portal-case-detail', selectedCaseId]
      await queryClient.cancelQueries({ queryKey: key })
      const prev = queryClient.getQueryData<PortalCaseDetailDto>(key)
      setMsgBody('')
      setMsgFile(null)
      if (prev) {
        queryClient.setQueryData<PortalCaseDetailDto>(key, {
          ...prev,
          messages: [
            ...prev.messages,
            {
              id: `optimistic-${Date.now()}`,
              senderType: 1,
              senderName: dashQuery.data?.doctorNameAr ?? user?.fullName ?? 'Doctor',
              body: vars.text,
              hasAttachment: Boolean(vars.attachment),
              attachmentFileName: vars.attachment?.name ?? null,
              createdAtUtc: new Date().toISOString(),
            },
          ],
        })
      }
      return { prev, text: vars.text, attachment: vars.attachment }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['portal-case-detail', selectedCaseId], ctx.prev)
      if (ctx) {
        setMsgBody(ctx.text)
        setMsgFile(ctx.attachment)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['portal-case-detail', selectedCaseId] })
      void queryClient.invalidateQueries({ queryKey: ['portal-dashboard'] })
    },
  })

  const dash = dashQuery.data
  const cases = casesQuery.data?.items ?? []
  const detail = detailQuery.data

  const kpis = dash
    ? [
        { key: 'all', count: dash.totalCases, ar: 'إجمالي الحالات', en: 'Total Cases', fr: 'Total', accent: 'var(--brand-teal-ink)' },
        { key: 'new', count: dash.newCases, ar: 'حالات جديدة', en: 'New', fr: 'Nouveaux', accent: '#2563EB' },
        { key: 'in_production', count: dash.inProductionCases, ar: 'قيد التصنيع', en: 'In Production', fr: 'En production', accent: '#0D9488' },
        { key: 'overdue', count: dash.overdueCases, ar: 'متأخرة', en: 'Overdue', fr: 'En retard', accent: '#DC2626' },
        { key: 'waiting_approval', count: dash.waitingApprovalCases, ar: 'بانتظار موافقتك', en: 'Waiting Approval', fr: 'Attente approbation', accent: '#D97706' },
        { key: 'ready', count: dash.readyForDeliveryCases, ar: 'جاهزة للتسليم', en: 'Ready', fr: 'Prêts', accent: '#059669' },
        { key: 'delivered', count: dash.deliveredCases, ar: 'تم التسليم', en: 'Delivered', fr: 'Livrés', accent: '#6B7280' },
      ]
    : []

  if (linkError !== null) {
    return (
      <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="flex min-h-screen items-center justify-center p-4" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}>
        <div className="card-surface max-w-md space-y-3 rounded-2xl p-6 text-center">
          <WarningCircle size={44} className="mx-auto" style={{ color: 'var(--accent-coral)' }} />
          <h2 className="text-lg font-black">{pickLang(lang, 'تعذر فتح بوابة الطبيب', 'Unable to open Doctor Portal', 'Impossible d’ouvrir le portail')}</h2>
          <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>{linkError || pickLang(lang, 'الرابط غير صالح أو تم إلغاؤه أو انتهت صلاحيته.', 'Portal link is invalid, revoked, or expired.', 'Lien invalide, révoqué ou expiré.')}</p>
        </div>
      </div>
    )
  }

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen pb-10" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}>
      {/* Mobile-First Branded Header */}
      <header className="sticky top-0 z-30 border-b px-4 py-3 backdrop-blur-md" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-1)' }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {logoUrl ? (
              <img src={logoUrl} alt="Lab logo" decoding="async" fetchPriority="high" className="h-10 w-10 rounded-xl border object-contain p-0.5" style={{ borderColor: 'var(--border-hairline)' }} />
            ) : (
              <BrandMark size={38} />
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-black">
                {dash ? pickLang(lang, dash.labNameAr, dash.labNameEn, dash.labNameEn) : (user?.labNameAr ?? 'Denttag')}
              </div>
              <div className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {pickLang(lang, 'بوابة الطبيب', 'Doctor Portal', 'Portail Dentiste')} ·{' '}
                {dash ? pickLang(lang, dash.doctorNameAr, dash.doctorNameEn, dash.doctorNameEn) : user?.fullName}
                {dash?.clinicName ? ` · ${dash.clinicName}` : ''}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onSelectLang ? (
              <div className="flex overflow-hidden rounded-xl border text-[11px] font-bold" style={{ borderColor: 'var(--border-hairline)' }}>
                {(['ar', 'en', 'fr'] as Lang[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => onSelectLang(l)}
                    className="cursor-pointer px-2 py-1 uppercase"
                    style={{
                      backgroundColor: lang === l ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
                      color: lang === l ? '#fff' : 'var(--ink-secondary)',
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            ) : (
              <button type="button" onClick={onToggleLang} className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold uppercase">
                {lang}
              </button>
            )}
            {!linkToken && (
              <button type="button" onClick={() => void logout()} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold">
                <SignOut size={14} /> {pickLang(lang, 'خروج', 'Sign out', 'Quitter')}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 p-4">
        {!linkReady && (
          <div className="card-surface rounded-2xl p-10 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'جاري التحقق من رابط البوابة الآمن...', 'Verifying secure doctor portal link...', 'Vérification du lien sécurisé...')}
          </div>
        )}

        {mustChange && <ChangePasswordGate lang={lang} onDone={refreshMe} />}

        {enabled && (
          <>
            {/* 7 KPI Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {kpis.map((k) => {
                const active = bucket === k.key
                return (
                  <button
                    key={k.key}
                    type="button"
                    onClick={() => setBucket(k.key)}
                    className="card-surface cursor-pointer rounded-2xl p-3 text-start transition"
                    style={{
                      borderColor: active ? k.accent : 'var(--border-hairline)',
                      boxShadow: active ? `0 0 0 2px ${k.accent}33` : undefined,
                    }}
                  >
                    <div className="font-num text-2xl font-black" style={{ color: k.accent }}>{k.count}</div>
                    <div className="mt-0.5 text-[11px] font-bold leading-tight" style={{ color: 'var(--ink-secondary)' }}>
                      {pickLang(lang, k.ar, k.en, k.fr)}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Search & Filters + Cards/Table Switch */}
            <div className="card-surface flex flex-wrap items-center gap-2.5 rounded-2xl p-3.5">
              <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border px-3 py-2" style={inputStyle}>
                <MagnifyingGlass size={15} style={{ color: 'var(--brand-teal-ink)' }} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={pickLang(lang, 'ابحث برقم الحالة أو المريض...', 'Search case # or patient...', 'Rechercher n° de cas ou patient...')}
                  className="w-full bg-transparent text-xs"
                />
              </div>
              <input
                value={serviceFilter}
                onChange={(e) => setServiceFilter(e.target.value)}
                placeholder={pickLang(lang, 'نوع الخدمة (مثلاً زيركون)', 'Service type (e.g. Zirconia)', 'Type de prothèse')}
                className="w-40 rounded-xl border px-3 py-2 text-xs"
                style={inputStyle}
              />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-36 rounded-xl border px-2.5 py-2 text-xs"
                style={inputStyle}
              />
              <div className="flex overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className="cursor-pointer p-2"
                  style={{ backgroundColor: viewMode === 'cards' ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)', color: viewMode === 'cards' ? '#fff' : 'var(--ink-secondary)' }}
                  title="Cards"
                >
                  <SquaresFour size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className="cursor-pointer p-2"
                  style={{ backgroundColor: viewMode === 'table' ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)', color: viewMode === 'table' ? '#fff' : 'var(--ink-secondary)' }}
                  title="Table"
                >
                  <ListBullets size={16} />
                </button>
              </div>
            </div>

            {/* My Cases (Cards or Table) */}
            {casesQuery.isLoading ? (
              <CardGridSkeleton count={4} colsClass="grid-cols-1 md:grid-cols-2" />
            ) : cases.length === 0 ? (
              <div className="card-surface rounded-2xl p-10 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                {pickLang(lang, 'لا توجد حالات مطابقة للفلتر الحالي.', 'No cases match your current filter.', 'Aucun cas correspondant.')}
              </div>
            ) : viewMode === 'cards' ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {cases.map((c) => {
                  const st = CASE_STATUS_META[c.status] ?? CASE_STATUS_META[0]
                  return (
                    <div
                      key={c.id}
                      {...pressable(() => { setSelectedCaseId(c.id); setDetailTab(c.pendingDesigns > 0 ? 'designs' : 'overview') })}
                      className="card-surface cursor-pointer space-y-2.5 rounded-2xl p-4 transition hover:border-[var(--brand-teal-solid)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-num text-sm font-black" dir="ltr">{c.caseNumber}</span>
                            {c.isOverdue && (
                              <span className="rounded-md bg-danger-tint px-1.5 py-0.5 text-[10px] font-bold text-danger">
                                {pickLang(lang, 'متأخرة', 'Overdue', 'En retard')}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                            {c.patientName}
                          </div>
                        </div>
                        <span className="rounded-lg px-2.5 py-1 text-[11px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                          {pickLang(lang, st.ar, st.en, st.fr)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                        <div><b>{pickLang(lang, 'الخدمة:', 'Service:', 'Service :')}</b> {pickLang(lang, c.serviceNameAr ?? '—', c.serviceNameEn ?? c.serviceNameAr ?? '—')}</div>
                        <div><b>{pickLang(lang, 'الأسنان:', 'Teeth:', 'Dents :')}</b> <bdi dir="ltr">{c.toothNumbersCsv || '—'}</bdi></div>
                        <div><b>{pickLang(lang, 'اللون / الخامة:', 'Shade / Mat:', 'Teinte :')}</b> {c.shade || '—'} {c.material ? `· ${c.material}` : ''}</div>
                        <div><b>{pickLang(lang, 'المرحلة:', 'Stage:', 'Étape :')}</b> {pickLang(lang, c.currentStageNameAr ?? '—', c.currentStageNameEn ?? c.currentStageNameAr ?? '—')}</div>
                        <div><b>{pickLang(lang, 'الإنشاء:', 'Created:', 'Créé :')}</b> {fmtDate(c.receivedAtUtc, lang)}</div>
                        <div><b>{pickLang(lang, 'التسليم:', 'Due:', 'Échéance :')}</b> {c.dueDateUtc ? fmtDate(c.dueDateUtc, lang) : '—'}</div>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                        <div className="h-full rounded-full transition-all" style={{ width: `${c.progressPercent ?? 0}%`, backgroundColor: 'var(--brand-teal-solid)' }} />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex flex-wrap gap-1.5">
                          {c.pendingDesigns > 0 && (
                            <span className="rounded-lg px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
                              ⚡ {pickLang(lang, `${c.pendingDesigns} تصميم ينتظر موافقتك`, `${c.pendingDesigns} design awaiting approval`, `${c.pendingDesigns} conception(s) en attente`)}
                            </span>
                          )}
                          {c.pendingDesigns === 0 && c.latestDesignStatus === DesignStatus.Approved && (
                            <span className="rounded-lg px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                              ✓ {pickLang(lang, 'التصميم معتمد', 'Design Approved', 'Conception approuvée')}
                            </span>
                          )}
                          {(c.unreadMessagesCount ?? 0) > 0 && (
                            <span className="rounded-lg px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                              💬 {c.unreadMessagesCount}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                          {pickLang(lang, 'عرض التفاصيل ←', 'Open Details →', 'Voir détails →')}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="card-surface overflow-x-auto rounded-2xl">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}>
                      <th className="p-3 text-start">{pickLang(lang, 'رقم الحالة', 'Case #', 'N° Cas')}</th>
                      <th className="p-3 text-start">{pickLang(lang, 'المريض', 'Patient', 'Patient')}</th>
                      <th className="p-3 text-start">{pickLang(lang, 'الخدمة', 'Service', 'Service')}</th>
                      <th className="p-3 text-start">{pickLang(lang, 'الأسنان', 'Teeth', 'Dents')}</th>
                      <th className="p-3 text-start">{pickLang(lang, 'اللون', 'Shade', 'Teinte')}</th>
                      <th className="p-3 text-start">{pickLang(lang, 'المرحلة', 'Stage', 'Étape')}</th>
                      <th className="p-3 text-start">{pickLang(lang, 'التسليم', 'Due', 'Échéance')}</th>
                      <th className="p-3 text-start">{pickLang(lang, 'الحالة', 'Status', 'Statut')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cases.map((c) => {
                      const st = CASE_STATUS_META[c.status] ?? CASE_STATUS_META[0]
                      return (
                        <tr
                          key={c.id}
                          {...pressable(() => { setSelectedCaseId(c.id); setDetailTab('overview') })}
                          className="cursor-pointer border-b hover:bg-[var(--bg-surface-2)]"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          <td className="font-num p-3 font-black" dir="ltr">{c.caseNumber}</td>
                          <td className="p-3">{c.patientName}</td>
                          <td className="p-3">{pickLang(lang, c.serviceNameAr ?? '—', c.serviceNameEn ?? c.serviceNameAr ?? '—')}</td>
                          <td className="p-3" dir="ltr">{c.toothNumbersCsv || '—'}</td>
                          <td className="p-3">{c.shade || '—'}</td>
                          <td className="p-3">{pickLang(lang, c.currentStageNameAr ?? '—', c.currentStageNameEn ?? '—')}</td>
                          <td className="p-3">{c.dueDateUtc ? fmtDate(c.dueDateUtc, lang) : '—'}</td>
                          <td className="p-3">
                            <span className="rounded-lg px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                              {pickLang(lang, st.ar, st.en, st.fr)}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <PaginationBar
              lang={lang}
              page={page}
              pageSize={PAGE_SIZE}
              totalCount={casesQuery.data?.totalCount ?? cases.length}
              onPageChange={setPage}
              isFetching={casesQuery.isFetching}
            />
          </>
        )}
      </main>

      {/* Case Details Drawer Modal */}
      {selectedCaseId && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center sm:p-4" onClick={() => setSelectedCaseId(null)}>
          <div
            className="bento-card flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
            style={{ backgroundColor: 'var(--bg-surface-solid)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b px-5 py-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <h3 className="font-num text-base font-black" dir="ltr">{detail?.caseNumber ?? '...'}</h3>
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {detail?.patientDisplay} · {detail?.dueDateUtc ? `${pickLang(lang, 'التسليم المتوقع:', 'Expected:', 'Échéance :')} ${fmtDate(detail.dueDateUtc, lang)}` : ''}
                </p>
              </div>
              <button aria-label="إغلاق · Close" type="button" onClick={() => setSelectedCaseId(null)} className="btn-surface cursor-pointer rounded-xl p-2">
                <X size={16} />
              </button>
            </div>

            {/* Detail Sub-tabs */}
            <div className="flex flex-wrap gap-1.5 border-b px-5 py-2.5" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <button type="button" onClick={() => setDetailTab('overview')} className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${detailTab === 'overview' ? 'btn-coral' : 'btn-surface'}`}>
                <ClockCountdown size={14} /> {pickLang(lang, 'التفاصيل وخط الإنتاج', 'Details & Timeline', 'Détails & Suivi')}
              </button>
              {detail?.settings.showDesigns !== false && (
                <button type="button" onClick={() => setDetailTab('designs')} className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${detailTab === 'designs' ? 'btn-coral' : 'btn-surface'}`}>
                  <FileText size={14} /> {pickLang(lang, 'التصميمات والاعتماد', 'Designs & Approval', 'Conceptions')}
                </button>
              )}
              {detail?.settings.allowComments !== false && (
                <button type="button" onClick={() => setDetailTab('messages')} className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${detailTab === 'messages' ? 'btn-coral' : 'btn-surface'}`}>
                  <ChatCircleDots size={14} /> {pickLang(lang, 'المحادثة مع المعمل', 'Lab Messages', 'Messages')} ({detail?.messages.length ?? 0})
                </button>
              )}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {detailQuery.isLoading || !detail ? (
                <p className="py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'جاري التحميل...', 'Loading...', 'Chargement...')}
                </p>
              ) : (
                <>
                  {detailTab === 'overview' && (
                    <>
                      {/* Requested Teeth & Services */}
                      <div className="space-y-2">
                        <h4 className="text-xs font-black">{pickLang(lang, 'الأسنان والخدمات المطلوبة', 'Teeth & Requested Services', 'Dents et prothèses demandées')}</h4>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {detail.items.map((it) => (
                            <div key={it.id} className="rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                              <div className="font-bold">{pickLang(lang, it.serviceNameAr, it.serviceNameEn)}</div>
                              <div className="mt-1 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                                {pickLang(lang, 'الأسنان:', 'Teeth:', 'Dents :')} <bdi dir="ltr">{it.toothNumbersCsv}</bdi> ({it.unitCount}) · {pickLang(lang, 'اللون:', 'Shade:', 'Teinte :')} {it.shade}
                                {it.material ? ` · ${it.material}` : ''}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Production Timeline */}
                      {detail.settings.showProductionTimeline && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-black">{pickLang(lang, 'مراحل التصنيع (Production Timeline)', 'Production Timeline', 'Chronologie de production')}</h4>
                            <span className="font-num text-xs font-black" style={{ color: 'var(--brand-teal-ink)' }}>{detail.progressPercent}%</span>
                          </div>
                          <div className="space-y-2">
                            {detail.timeline.map((s) => {
                              const st = STAGE_STATUS_META[s.status] ?? STAGE_STATUS_META[0]
                              const done = s.status === 2 || s.status === 4
                              return (
                                <div key={s.id} className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                                  <div className="flex items-center gap-2.5">
                                    <span className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black" style={{ backgroundColor: done ? 'var(--semantic-success-bg)' : 'var(--bg-surface-2)', color: done ? 'var(--semantic-success)' : 'var(--ink-secondary)' }}>
                                      {done ? <CheckCircle size={16} /> : s.sortOrder}
                                    </span>
                                    <div>
                                      <div className="font-bold">{pickLang(lang, s.stageNameAr, s.stageNameEn, s.stageNameFr ?? s.stageNameEn)}</div>
                                      {s.departmentName && <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{s.departmentName}</div>}
                                    </div>
                                  </div>
                                  <span className="rounded-lg px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                                    {pickLang(lang, st.ar, st.en, st.fr)}
                                  </span>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* Attachments */}
                      {detail.attachments.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-black">{pickLang(lang, 'صور الحالة والمرفقات', 'Case Photos & Attachments', 'Photos et pièces jointes')}</h4>
                          <div className="flex flex-wrap gap-2">
                            {detail.attachments.map((a) => (
                              <div key={a.id} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                                <span className="max-w-[160px] truncate font-semibold" dir="ltr">{a.fileName}</span>
                                {detail.settings.allowFileDownloads && (
                                  <>
                                    <button aria-label="عرض الملف · View file"
                                      type="button"
                                      onClick={() => setViewerAtt({ caseId: detail.id, id: a.id, fileName: a.fileName, ext: a.extension, contentType: a.contentType })}
                                      className="btn-surface cursor-pointer rounded-lg p-1"
                                    >
                                      <Eye size={13} />
                                    </button>
                                    <button aria-label="تحميل الملف · Download file"
                                      type="button"
                                      onClick={() => void downloadAuthedFile(`/api/v1/portal/cases/${detail.id}/attachments/${a.id}/download`, a.fileName)}
                                      className="btn-surface cursor-pointer rounded-lg p-1"
                                    >
                                      <DownloadSimple size={13} />
                                    </button>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* History */}
                      {detail.history.length > 0 && (
                        <div className="space-y-1.5">
                          <h4 className="text-xs font-black">{pickLang(lang, 'سجل التحديثات', 'Status History', 'Historique')}</h4>
                          <div className="space-y-1">
                            {detail.history.slice(0, 12).map((h) => (
                              <div key={h.id} className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                                <span>• {h.details ?? h.action}</span>
                                <span className="shrink-0 text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtDate(h.createdAtUtc, lang)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {detailTab === 'designs' && detail.settings.showDesigns && (
                    <CaseDesignsPanel
                      lang={lang}
                      mode="doctor"
                      allowDownloads={detail.settings.allowFileDownloads}
                      allowComments={detail.settings.allowComments}
                      allowApprove={detail.settings.allowDesignApproval}
                      allowModification={detail.settings.allowModificationRequests}
                      uploadLabel={pickLang(lang, 'إرسال ملف / صورة مرجعية للمعمل', 'Send File to Lab', 'Envoyer un fichier au labo')}
                      onDesignChanged={() => {
                        void queryClient.invalidateQueries({ queryKey: ['portal-case-detail', selectedCaseId] })
                        void queryClient.invalidateQueries({ queryKey: ['portal-cases'] })
                        void queryClient.invalidateQueries({ queryKey: ['portal-dashboard'] })
                      }}
                      endpoints={{
                        list: `/api/v1/portal/cases/${detail.id}/designs`,
                        upload: `/api/v1/portal/cases/${detail.id}/designs`,
                        download: (id) => `/api/v1/portal/designs/${id}/download`,
                        approve: (id) => `/api/v1/portal/designs/${id}/approve`,
                        reject: (id) => `/api/v1/portal/designs/${id}/reject`,
                        requestModification: (id) => `/api/v1/portal/designs/${id}/request-modification`,
                        addComment: (id) => `/api/v1/portal/designs/${id}/comments`,
                        commentAttachment: (dId, cId) => `/api/v1/portal/designs/${dId}/comments/${cId}/attachment`,
                      }}
                    />
                  )}

                  {detailTab === 'messages' && detail.settings.allowComments && (
                    <div className="space-y-3">
                      <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                        {detail.messages.length === 0 ? (
                          <p className="py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                            {pickLang(lang, 'ابدأ المحادثة مع المعمل بخصوص هذه الحالة.', 'Start a conversation with the lab about this case.', 'Démarrez une discussion avec le laboratoire.')}
                          </p>
                        ) : (
                          detail.messages.map((m) => (
                            <div
                              key={m.id}
                              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs ${m.senderType === 1 ? 'ms-auto' : 'me-auto'}`}
                              style={{ backgroundColor: m.senderType === 1 ? 'var(--bg-teal-tint)' : 'var(--bg-surface-1)', border: '1px solid var(--border-hairline)' }}
                            >
                              <div className="mb-1 flex items-center justify-between gap-3 text-[10px]">
                                <span className="font-black">{m.senderName}</span>
                                <span style={{ color: 'var(--ink-muted)' }}>{fmtDate(m.createdAtUtc, lang)}</span>
                              </div>
                              {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                              {m.hasAttachment && detail.settings.allowFileDownloads && (
                                <button
                                  type="button"
                                  onClick={() => void downloadAuthedFile(`/api/v1/portal/cases/${detail.id}/messages/${m.id}/attachment`, m.attachmentFileName ?? 'file')}
                                  className="mt-1 inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold underline"
                                  style={{ color: 'var(--brand-teal-ink)' }}
                                >
                                  <DownloadSimple size={12} /> {m.attachmentFileName}
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={msgBody}
                          onChange={(e) => setMsgBody(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !sendMsgMutation.isPending && (msgBody.trim() || msgFile)) {
                              e.preventDefault()
                              sendMsgMutation.mutate({ text: msgBody.trim(), attachment: msgFile })
                            }
                          }}
                          placeholder={pickLang(lang, 'اكتب رسالة أو تعليقاً للمعمل...', 'Write a message to the lab...', 'Écrire un message au laboratoire...')}
                          className="min-w-[180px] flex-1 rounded-xl border px-3 py-2 text-xs"
                          style={inputStyle}
                        />
                        <label className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold">
                          <Paperclip size={14} />
                          <span className="max-w-[80px] truncate">{msgFile ? msgFile.name : pickLang(lang, 'مرفق', 'File', 'Fichier')}</span>
                          <input type="file" className="hidden" onChange={(e) => setMsgFile(e.target.files?.[0] ?? null)} />
                        </label>
                        <button
                          type="button"
                          disabled={(!msgBody.trim() && !msgFile) || sendMsgMutation.isPending}
                          onClick={() => sendMsgMutation.mutate({ text: msgBody.trim(), attachment: msgFile })}
                          className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                        >
                          <PaperPlaneTilt size={14} /> {pickLang(lang, 'إرسال', 'Send', 'Envoyer')}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {viewerAtt && (
        <Suspense fallback={null}>
          <StlViewerModal
            lang={lang}
            caseId={viewerAtt.caseId}
            customDownloadUrl={`/api/v1/portal/cases/${viewerAtt.caseId}/attachments/${viewerAtt.id}/download`}
            allowDownload={detail?.settings.allowFileDownloads ?? true}
            attachment={{ id: viewerAtt.id, originalFileName: viewerAtt.fileName, extension: viewerAtt.ext, contentType: viewerAtt.contentType }}
            onClose={() => setViewerAtt(null)}
          />
        </Suspense>
      )}
    </div>
  )
}
