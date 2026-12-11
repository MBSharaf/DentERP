import {
  Archive,
  ArrowCounterClockwise,
  Barcode,
  BellRinging,
  Buildings,
  CaretLeft,
  ChartBar,
  ChartLineUp,
  Coins,
  Crown,
  Cube,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  Factory,
  FileText,
  FlowArrow,
  Headset,
  UserPlus,
  Heartbeat,
  Kanban,
  List,
  MagnifyingGlass,
  Medal,
  Megaphone,
  MoonStars,
  Package,
  Plus,
  Receipt,
  ShieldCheck,
  ShieldWarning,
  SignOut,
  Sparkle,
  SquaresFour,
  Stethoscope,
  SunHorizon,
  Tag,
  Ticket,
  Translate,
  UsersThree,
  X,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { lazy, Suspense, useEffect, useState } from 'react'
import {
  authedJson,
  IS_DEMO_PREVIEW,
  resetDemoPreview,
  type AppNotificationItem,
  type PlatformAnnouncementItem,
  type PlatformGlobalSearchResult,
} from './api/client'
import { isPlatformRole, pickLang, ROLE_LABELS, setGlobalFinanceMasked } from './api/enums'
import { BrandMark, BrandWordmark } from './components/BrandMark'
import { LabLogo } from './components/LabLogo'
import { EmailUnverifiedBanner, EmailVerifyLinkNotice } from './components/EmailVerification'
import { isValidNavKey, NotificationBell } from './components/NotificationBell'
import { SiteFooter } from './components/SiteFooter'
import { PaymobReturnNotice } from './components/PaymobReturnNotice'
import { PwaInstallBanner } from './components/PwaInstallBanner'
import { canRoleViewSubscription, SubscriptionCountdownBanner, subscriptionNeedsAttention } from './components/SubscriptionCountdownBanner'
import { useAuth } from './context/AuthContext'
import { translations, type Lang, type NavKey, type Theme } from './i18n/translations'
import { navigatePublic, usePublicRoute } from './lib/publicRoutes'

// Lazy-loaded route views & heavy modals (Code Splitting for instant initial load!)
const AccountingView = lazy(() => import('./views/AccountingView').then((m) => ({ default: m.AccountingView })))
const AdminTenantsView = lazy(() => import('./views/AdminTenantsView').then((m) => ({ default: m.AdminTenantsView })))
const AuthView = lazy(() => import('./views/AuthView').then((m) => ({ default: m.AuthView })))
const LandingView = lazy(() => import('./views/LandingView').then((m) => ({ default: m.LandingView })))
const CasesView = lazy(() => import('./views/CasesView').then((m) => ({ default: m.CasesView })))
const DoctorPortalView = lazy(() => import('./views/DoctorPortalView'))
const LabApprovalsView = lazy(() => import('./views/LabApprovalsView'))
const LabPendingApprovalView = lazy(() => import('./views/LabPendingApprovalView'))
const CeoDashboardView = lazy(() => import('./views/CeoDashboardView').then((m) => ({ default: m.CeoDashboardView })))
const DashboardView = lazy(() => import('./views/DashboardView').then((m) => ({ default: m.DashboardView })))
const DoctorsView = lazy(() => import('./views/DoctorsView').then((m) => ({ default: m.DoctorsView })))
const InventoryView = lazy(() => import('./views/InventoryView').then((m) => ({ default: m.InventoryView })))
const MillingView = lazy(() => import('./views/MillingView').then((m) => ({ default: m.MillingView })))
const InvoicesView = lazy(() => import('./views/InvoicesView').then((m) => ({ default: m.InvoicesView })))
const LabBillingView = lazy(() => import('./views/LabBillingView').then((m) => ({ default: m.LabBillingView })))
const LabProfileView = lazy(() => import('./views/LabProfileView').then((m) => ({ default: m.LabProfileView })))
const NewCaseView = lazy(() => import('./views/NewCaseView').then((m) => ({ default: m.NewCaseView })))
const PlatformFinanceView = lazy(() => import('./views/PlatformFinanceView').then((m) => ({ default: m.PlatformFinanceView })))
const ProductionBoardView = lazy(() => import('./views/ProductionBoardView').then((m) => ({ default: m.ProductionBoardView })))
const ContactMessagesView = lazy(() => import('./views/ContactMessagesView').then((m) => ({ default: m.ContactMessagesView })))
const SupportTicketsView = lazy(() => import('./views/SupportTicketsView').then((m) => ({ default: m.SupportTicketsView })))
const TechniciansPayrollView = lazy(() => import('./views/TechniciansPayrollView').then((m) => ({ default: m.TechniciansPayrollView })))
const SystemHealthView = lazy(() => import('./views/SystemHealthView').then((m) => ({ default: m.SystemHealthView })))
const QuickScanModal = lazy(() => import('./components/QuickScanModal').then((m) => ({ default: m.QuickScanModal })))
const PublicPageView = lazy(() => import('./views/PublicPageView').then((m) => ({ default: m.PublicPageView })))
const DepartmentsAndWorkflowsView = lazy(() =>
  import('./views/DepartmentsAndWorkflowsView').then((m) => ({ default: m.DepartmentsAndWorkflowsView })),
)
const DepartmentDashboardView = lazy(() =>
  import('./views/DepartmentDashboardView').then((m) => ({ default: m.DepartmentDashboardView })),
)
const OutsourcingView = lazy(() => import('./views/OutsourcingView').then((m) => ({ default: m.OutsourcingView })))
const SupplierShareView = lazy(() => import('./views/SupplierShareView'))
const RemakesView = lazy(() => import('./views/RemakesView').then((m) => ({ default: m.RemakesView })))
const NotificationsView = lazy(() => import('./views/NotificationsView').then((m) => ({ default: m.NotificationsView })))
const DataTransferView = lazy(() => import('./views/DataTransferView').then((m) => ({ default: m.DataTransferView })))
// Matches Denttag.Domain.Enums.LabApprovalStatus
const LAB_APPROVAL_STATES = ['Approved', 'PendingApproval', 'Rejected'] as const
const LAB_APPROVED = LAB_APPROVAL_STATES.indexOf('Approved')
const LAB_REJECTED = LAB_APPROVAL_STATES.indexOf('Rejected')

const FinanceUnlockModal = lazy(() => import('./components/FinanceUnlockModal').then((m) => ({ default: m.FinanceUnlockModal })))

function ViewLoadingFallback() {
  return (
    <div className="bento-card flex min-h-[260px] items-center justify-center p-8">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#76ABAE]/25 border-t-[#76ABAE]" />
        <p className="text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
          جاري التحميل...
        </p>
      </div>
    </div>
  )
}

interface SearchHit {
  id: string
  title: string
  subtitle: string
  kind: string
  badge?: string | null
}

interface LabGlobalSearchResult {
  cases: SearchHit[]
  doctors: SearchHit[]
  invoices: SearchHit[]
  materials?: SearchHit[]
  suppliers?: SearchHit[]
  tickets?: SearchHit[]
}

export function App() {
  const { isAuthenticated, user, logout } = useAuth()
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('denttag_lang')
      return saved === 'en' || saved === 'fr' || saved === 'ar' ? saved : 'ar'
    } catch {
      return 'ar'
    }
  })
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('denttag_theme')
      return saved === 'dark' || saved === 'light' ? saved : 'light'
    } catch {
      return 'light'
    }
  })
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard')
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [financeLocked, setFinanceLocked] = useState(false)
  const [financeUnlockOpen, setFinanceUnlockOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [deepCaseId, setDeepCaseId] = useState<string | null>(null)
  const [deepDoctorId, setDeepDoctorId] = useState<string | null>(null)
  const [deepTenantId, setDeepTenantId] = useState<string | null>(null)
  const [prefillTicketSubject, setPrefillTicketSubject] = useState<string>('')
  const [prefillTicketCategory, setPrefillTicketCategory] = useState<string>('Technical')
  const [dismissedBroadcastIds, setDismissedBroadcastIds] = useState<string[]>([])
  const [quickScanOpen, setQuickScanOpen] = useState(false)
  const publicRoute = usePublicRoute()

  const t = translations[lang]

  // Role & Granular Permissions (Platform Team vs Laboratory Team)
  const isPlatformTeam = isPlatformRole(user?.role)
  const isCeo = user?.role === 'PlatformAdmin'
  const pPerms = user?.platformPermissions
  const canSeeCeoDash = isCeo || Boolean(pPerms?.canViewCeoAnalytics)
  const canSeePlatformFinance = isCeo || Boolean(pPerms?.canViewFinance || pPerms?.canApprovePayments)
  const canSeeTenants =
    isCeo ||
    Boolean(pPerms?.canManageTenants || pPerms?.canApproveGraceRequests || pPerms?.canViewCeoAnalytics || pPerms?.canApprovePayments)
  const canSeePlatformTickets = isCeo || Boolean(pPerms?.canManageSupportTickets || pPerms?.canManageTenants)
  const canSeeGrace = isCeo || Boolean(pPerms?.canApproveGraceRequests || pPerms?.canManageTenants)
  const canApproveLabs = isCeo || Boolean(pPerms?.canManageTenants)
  const canSeePromos = isCeo || Boolean(pPerms?.canManagePromoCodes)
  const canSeeBroadcasts = isCeo || Boolean(pPerms?.canSendBroadcasts)
  const canSeePlatformStaff = isCeo || Boolean(pPerms?.canManagePlatformStaff)
  const canSeePlatformAudit = isCeo || Boolean(pPerms?.canViewAuditLogs)

  const isLabOwnerOnly = user?.role === 'LabOwner'
  const isOwnerOrManager = user?.role === 'LabOwner' || user?.role === 'LabManager'
  const isScopedTech = user?.role === 'Technician' || Boolean(user?.permissions?.onlyAssignedCases)
  const canAssignTech =
    !isPlatformTeam &&
    (isOwnerOrManager || user?.role === 'Supervisor' || Boolean(user?.permissions?.canAssignTechnicians))
  const canCreateCase =
    !isPlatformTeam &&
    (isOwnerOrManager || user?.role === 'Supervisor' || user?.role === 'Receptionist' || Boolean(user?.permissions?.canCreateCases))
  const canSeeDoctors =
    !isPlatformTeam &&
    (isOwnerOrManager || user?.role === 'Supervisor' || user?.role === 'Receptionist' || user?.role === 'Accountant' || Boolean(user?.permissions?.canManageDoctors))
  const canSeeInvoices =
    !isPlatformTeam &&
    (isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.permissions?.canManageInvoices))
  const canSeeInventory =
    !isPlatformTeam &&
    (isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.permissions?.canManageInventory))
  const canSeeAccounting =
    !isPlatformTeam &&
    (isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.permissions?.canViewFinance))
  const canManageBlocks = !isPlatformTeam && (user?.role === 'LabOwner' || Boolean(user?.permissions?.canManageBlocks))
  const canSeeMilling = canManageBlocks || (!isPlatformTeam && Boolean(user?.permissions?.canLinkCaseBlocks))
  const canSeeLabSetup = !isPlatformTeam && (isOwnerOrManager || Boolean(user?.permissions?.canManageCatalog))
  const canSeeDashboard = !isPlatformTeam && !isScopedTech
  const canSeePrices =
    isPlatformTeam || isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.canViewPrices || user?.permissions?.canViewPrices)
  const canToggleFinancePrivacy = isPlatformTeam
    ? isCeo || canSeeCeoDash || canSeePlatformFinance
    : canSeePrices
  const effectiveFinanceLocked = financeLocked || !canSeePrices
  // Mask every fmtMoney() figure synchronously across ALL Lab & Platform views whenever finance privacy lock is ON
  setGlobalFinanceMasked(isAuthenticated && effectiveFinanceLocked)
  const showSubscriptionCountdown =
    canRoleViewSubscription(user?.role) && Boolean(user?.subscription && subscriptionNeedsAttention(user.subscription))

  // Persist finance lock per-user in localStorage so page refresh cannot bypass privacy lock
  useEffect(() => {
    if (!user?.userId) {
      setFinanceLocked(false)
      setFinanceUnlockOpen(false)
      return
    }
    try {
      setFinanceLocked(localStorage.getItem(`denttag_finance_locked_${user.userId}`) === '1')
    } catch {
      setFinanceLocked(false)
    }
    setFinanceUnlockOpen(false)
  }, [user?.userId])

  const setPersistedFinanceLocked = (locked: boolean) => {
    setFinanceLocked(locked)
    if (!user?.userId) return
    try {
      if (locked) localStorage.setItem(`denttag_finance_locked_${user.userId}`, '1')
      else localStorage.removeItem(`denttag_finance_locked_${user.userId}`)
    } catch {
      // ignore storage quota errors
    }
  }

  const cycleLang = () => setLang((p) => (p === 'ar' ? 'en' : p === 'en' ? 'fr' : 'ar'))

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.title = pickLang(
      lang,
      'دنت تاج (Denttag) — نظام ERP السحابي المتكامل لإدارة معامل الأسنان',
      'Denttag — Cloud Dental Lab ERP System',
      'Denttag — ERP Cloud pour Laboratoires Dentaires',
    )
    try {
      localStorage.setItem('denttag_lang', lang)
    } catch {
      // ignore storage quota errors
    }
  }, [lang])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('denttag_theme', theme)
    } catch {
      // ignore storage quota errors
    }
  }, [theme])

  useEffect(() => {
    if (isAuthenticated && publicRoute?.kind === 'auth') {
      navigatePublic('/')
    }
  }, [isAuthenticated, publicRoute])

  useEffect(() => {
    if (!user) return
    if (isPlatformTeam) {
      if (canSeeCeoDash) setActiveNav('ceo-dashboard')
      else if (canSeeTenants) setActiveNav('admin-tenants')
      else if (canSeePlatformFinance) setActiveNav('platform-finance')
      else if (canSeePlatformTickets) setActiveNav('platform-tickets')
      else setActiveNav('platform-grace')
    } else if (isScopedTech) {
      setActiveNav('cases')
    } else {
      setActiveNav('dashboard')
    }
    setMobileDrawerOpen(false)
  }, [user?.userId, isPlatformTeam, isScopedTech, canSeeCeoDash, canSeeTenants, canSeePlatformFinance, canSeePlatformTickets])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (isAuthenticated) setSearchOpen((prev) => !prev)
      }
      if (e.key === 'Escape') {
        setSearchOpen(false)
        setMobileDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isAuthenticated])

  const labSearchQuery = useQuery({
    queryKey: ['global-search-lab', searchQuery],
    queryFn: () => authedJson<LabGlobalSearchResult>(`/api/v1/cases/search?q=${encodeURIComponent(searchQuery.trim())}`),
    enabled: isAuthenticated && !isPlatformTeam && searchOpen && searchQuery.trim().length >= 1,
  })

  const platformSearchQuery = useQuery({
    queryKey: ['global-search-platform', searchQuery],
    queryFn: () => authedJson<PlatformGlobalSearchResult>(`/api/v1/platform/search?q=${encodeURIComponent(searchQuery.trim())}`),
    enabled: isAuthenticated && isPlatformTeam && searchOpen && searchQuery.trim().length >= 1,
  })

  const labBroadcastsQuery = useQuery({
    queryKey: ['lab-active-announcements', user?.tenantId],
    queryFn: () => authedJson<PlatformAnnouncementItem[]>('/api/v1/lab/announcements/active'),
    enabled: isAuthenticated && !isPlatformTeam && user?.role !== 'Doctor' && (user?.labApprovalStatus ?? LAB_APPROVED) === LAB_APPROVED && Boolean(user?.tenantId),
    staleTime: 60_000,
  })

  const visibleBroadcasts = (labBroadcastsQuery.data ?? []).filter((a) => !dismissedBroadcastIds.includes(a.id))

  // Public & token-scoped portals (/home, /login, /signup, /doctor-portal/:token, /supplier-order/:token, /about, /contact, /legal/*)
  if (publicRoute) {
    if (publicRoute.kind === 'doctor-portal') {
      return (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><ViewLoadingFallback /></div>}>
          <DoctorPortalView linkToken={publicRoute.token} lang={lang} onToggleLang={cycleLang} onSelectLang={setLang} />
        </Suspense>
      )
    }
    if (publicRoute.kind === 'supplier-order') {
      return (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><ViewLoadingFallback /></div>}>
          <SupplierShareView token={publicRoute.token} lang={lang} onSelectLang={setLang} />
        </Suspense>
      )
    }
    if (publicRoute.kind === 'home') {
      return (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><ViewLoadingFallback /></div>}>
          <LandingView
            lang={lang}
            theme={theme}
            onSelectLang={setLang}
            onToggleTheme={() => setTheme((p) => (p === 'light' ? 'dark' : 'light'))}
            isAuthenticated={isAuthenticated}
          />
        </Suspense>
      )
    }
    if (publicRoute.kind === 'auth') {
      if (!isAuthenticated) {
        return (
          <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><ViewLoadingFallback /></div>}>
            <AuthView
              lang={lang}
              theme={theme}
              initialMode={publicRoute.mode}
              onToggleLang={cycleLang}
              onToggleTheme={() => setTheme((p) => (p === 'light' ? 'dark' : 'light'))}
            />
          </Suspense>
        )
      }
    } else {
      return (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><ViewLoadingFallback /></div>}>
          <PublicPageView
            route={publicRoute}
            lang={lang}
            theme={theme}
            onToggleLang={cycleLang}
            onToggleTheme={() => setTheme((p) => (p === 'light' ? 'dark' : 'light'))}
          />
        </Suspense>
      )
    }
  }

  if (!isAuthenticated) {
    // Preserve emailed verification links (`/?verifyEmail=1&uid=...&token=...`) by routing straight to AuthView
    const isVerifyEmailLanding = typeof window !== 'undefined' && window.location.search.includes('verifyEmail=')
    if (isVerifyEmailLanding) {
      return (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><ViewLoadingFallback /></div>}>
          <AuthView
            lang={lang}
            theme={theme}
            initialMode="login"
            onToggleLang={cycleLang}
            onToggleTheme={() => setTheme((p) => (p === 'light' ? 'dark' : 'light'))}
          />
        </Suspense>
      )
    }
    return (
      <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><ViewLoadingFallback /></div>}>
        <LandingView
          lang={lang}
          theme={theme}
          onSelectLang={setLang}
          onToggleTheme={() => setTheme((p) => (p === 'light' ? 'dark' : 'light'))}
          isAuthenticated={false}
        />
      </Suspense>
    )
  }

  const labApproval = user?.labApprovalStatus ?? LAB_APPROVED
  if (!isPlatformTeam && labApproval !== LAB_APPROVED) {
    return (
      <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><ViewLoadingFallback /></div>}>
        <LabPendingApprovalView lang={lang} rejected={labApproval === LAB_REJECTED} />
      </Suspense>
    )
  }

  if (user?.role === 'Doctor') {
    return (
      <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><ViewLoadingFallback /></div>}>
        <DoctorPortalView lang={lang} onToggleLang={cycleLang} onSelectLang={setLang} />
      </Suspense>
    )
  }

  const navigateTo = (key: NavKey) => {
    setActiveNav(key)
    setMobileDrawerOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openCaseById = (id: string) => {
    setDeepCaseId(id)
    navigateTo('cases')
    setSearchOpen(false)
  }

  const openDoctorById = (id: string) => {
    setDeepDoctorId(id)
    navigateTo('doctors')
    setSearchOpen(false)
  }

  const openTenant360 = (id: string) => {
    setDeepTenantId(id)
    navigateTo('admin-tenants')
    setSearchOpen(false)
  }

  const handleNotificationClick = (n: AppNotificationItem) => {
    if (n.category === 'Case' || n.category === 'Remake') {
      if (n.entityId && n.actionRoute === 'cases') {
        openCaseById(n.entityId)
        return
      }
    }
    if (isValidNavKey(n.actionRoute)) {
      navigateTo(n.actionRoute)
    }
  }

  const pageTitleMap: Record<NavKey, string> = {
    dashboard: t.navDashboard,
    'new-case': t.navNewCase,
    cases: isScopedTech ? t.navMyTasks : t.navCases,
    production: t.navProduction,
    departments: t.navDepartments,
    'dept-dashboard': t.navDeptDashboard,
    outsourcing: t.navOutsourcing,
    remakes: t.navRemakes,
    notifications: t.navNotifications,
    'data-transfer': t.navDataTransfer,
    dispatch: t.navDispatch,
    doctors: t.navDoctors,
    invoices: t.navInvoices,
    inventory: t.navInventory,
    milling: t.navMilling,
    accounting: t.navAccounting,
    commissions: t.navCommissions,
    'lab-billing': t.navLabBilling,
    'lab-support': t.navLabSupport,
    'lab-profile': t.navLabProfile,
    'ceo-dashboard': t.navCeoDashboard,
    'platform-finance': t.navPlatformFinance,
    'admin-tenants': t.navAdminTenants,
    'platform-tickets': t.navPlatformTickets,
    'platform-messages': t.navPlatformMessages,
    'platform-grace': t.navPlatformGrace,
    'lab-approvals': t.navLabApprovals,
    'platform-promos': t.navPlatformPromos,
    'platform-broadcasts': t.navPlatformBroadcasts,
    'platform-staff': t.navPlatformStaff,
    'platform-audit': t.navPlatformAudit,
    'platform-health': t.navPlatformHealth,
  }

  const labDisplayName = isPlatformTeam
    ? lang === 'ar'
      ? 'مركز إدارة منصة دنت تاج'
      : 'Denttag Platform Control Center'
    : lang === 'ar'
      ? user?.labNameAr || t.labWorkspace
      : user?.labNameEn || t.labWorkspace

  const roleMeta = user?.role ? ROLE_LABELS[user.role] : null
  const roleLabel = roleMeta ? pickLang(lang, roleMeta.ar, roleMeta.en, roleMeta.fr) : user?.role

  const renderNavGroups = (collapsed: boolean, idSuffix: string) => (
    <>
      {isPlatformTeam ? (
        <>
          <nav className={`space-y-1.5 ${collapsed ? 'flex flex-col items-center' : ''}`}>
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                {lang === 'ar' ? 'إدارة المنصة والمالية' : 'Platform & Finance'}
              </p>
            )}
            {canSeeCeoDash && (
              <SidebarButton active={activeNav === 'ceo-dashboard'} collapsed={collapsed} icon={ChartLineUp} label={t.navCeoDashboard} layoutGroup={idSuffix} onClick={() => navigateTo('ceo-dashboard')} />
            )}
            {canSeePlatformFinance && (
              <SidebarButton active={activeNav === 'platform-finance'} collapsed={collapsed} icon={Coins} label={t.navPlatformFinance} layoutGroup={idSuffix} onClick={() => navigateTo('platform-finance')} />
            )}
            {canSeeTenants && (
              <SidebarButton active={activeNav === 'admin-tenants'} collapsed={collapsed} icon={ShieldCheck} label={t.navAdminTenants} layoutGroup={idSuffix} onClick={() => navigateTo('admin-tenants')} />
            )}
            {canSeePlatformTickets && (
              <SidebarButton active={activeNav === 'platform-tickets'} collapsed={collapsed} icon={Ticket} label={t.navPlatformTickets} layoutGroup={idSuffix} onClick={() => navigateTo('platform-tickets')} />
            )}
            {canSeePlatformTickets && (
              <SidebarButton active={activeNav === 'platform-messages'} collapsed={collapsed} icon={EnvelopeSimple} label={t.navPlatformMessages} layoutGroup={idSuffix} onClick={() => navigateTo('platform-messages')} />
            )}
            {canSeeGrace && (
              <SidebarButton active={activeNav === 'platform-grace'} collapsed={collapsed} icon={Headset} label={t.navPlatformGrace} layoutGroup={idSuffix} onClick={() => navigateTo('platform-grace')} />
            )}
            {canApproveLabs && (
              <SidebarButton active={activeNav === 'lab-approvals'} collapsed={collapsed} icon={UserPlus} label={t.navLabApprovals} layoutGroup={idSuffix} onClick={() => navigateTo('lab-approvals')} />
            )}
          </nav>

          {(canSeePromos || canSeeBroadcasts || canSeePlatformStaff || canSeePlatformAudit) && (
            <nav className={`space-y-1.5 ${collapsed ? 'flex flex-col items-center pt-2 border-t border-[var(--border-hairline)]' : ''}`}>
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                  {lang === 'ar' ? 'العروض والرقابة والفريق' : 'Governance & Team'}
                </p>
              )}
              {canSeePromos && (
                <SidebarButton active={activeNav === 'platform-promos'} collapsed={collapsed} icon={Tag} label={t.navPlatformPromos} layoutGroup={idSuffix} onClick={() => navigateTo('platform-promos')} />
              )}
              {canSeeBroadcasts && (
                <SidebarButton active={activeNav === 'platform-broadcasts'} collapsed={collapsed} icon={Megaphone} label={t.navPlatformBroadcasts} layoutGroup={idSuffix} onClick={() => navigateTo('platform-broadcasts')} />
              )}
              {canSeePlatformStaff && (
                <SidebarButton active={activeNav === 'platform-staff'} collapsed={collapsed} icon={UsersThree} label={t.navPlatformStaff} layoutGroup={idSuffix} onClick={() => navigateTo('platform-staff')} />
              )}
              {canSeePlatformAudit && (
                <SidebarButton active={activeNav === 'platform-audit'} collapsed={collapsed} icon={ShieldWarning} label={t.navPlatformAudit} layoutGroup={idSuffix} onClick={() => navigateTo('platform-audit')} />
              )}
              {isCeo && (
                <SidebarButton active={activeNav === 'platform-health'} collapsed={collapsed} icon={Heartbeat} label={t.navPlatformHealth} layoutGroup={idSuffix} onClick={() => navigateTo('platform-health')} />
              )}
            </nav>
          )}
        </>
      ) : (
        <>
          <nav className={`space-y-1.5 ${collapsed ? 'flex flex-col items-center' : ''}`}>
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                {t.navOperations}
              </p>
            )}
            {canSeeDashboard && (
              <SidebarButton active={activeNav === 'dashboard'} collapsed={collapsed} icon={SquaresFour} label={t.navDashboard} layoutGroup={idSuffix} onClick={() => navigateTo('dashboard')} />
            )}
            {canCreateCase && (
              <SidebarButton active={activeNav === 'new-case'} collapsed={collapsed} icon={Sparkle} label={t.navNewCase} layoutGroup={idSuffix} onClick={() => navigateTo('new-case')} />
            )}
            <SidebarButton active={activeNav === 'cases'} collapsed={collapsed} icon={FileText} label={isScopedTech ? t.navMyTasks : t.navCases} layoutGroup={idSuffix} onClick={() => navigateTo('cases')} />
            <SidebarButton active={activeNav === 'dept-dashboard'} collapsed={collapsed} icon={SquaresFour} label={t.navDeptDashboard} layoutGroup={idSuffix} onClick={() => navigateTo('dept-dashboard')} />
            <SidebarButton active={activeNav === 'production'} collapsed={collapsed} icon={Kanban} label={t.navProduction} layoutGroup={idSuffix} onClick={() => navigateTo('production')} />
            {canAssignTech && (
              <SidebarButton active={activeNav === 'dispatch'} collapsed={collapsed} icon={UsersThree} label={t.navDispatch} layoutGroup={idSuffix} onClick={() => navigateTo('dispatch')} />
            )}
            <SidebarButton active={activeNav === 'outsourcing'} collapsed={collapsed} icon={Factory} label={t.navOutsourcing} layoutGroup={idSuffix} onClick={() => navigateTo('outsourcing')} />
            <SidebarButton active={activeNav === 'remakes'} collapsed={collapsed} icon={ArrowCounterClockwise} label={t.navRemakes} layoutGroup={idSuffix} onClick={() => navigateTo('remakes')} />
            {canSeeMilling && (
              <SidebarButton active={activeNav === 'milling'} collapsed={collapsed} icon={Cube} label={t.navMilling} layoutGroup={idSuffix} onClick={() => navigateTo('milling')} />
            )}
            {canSeeDoctors && (
              <SidebarButton active={activeNav === 'doctors'} collapsed={collapsed} icon={Stethoscope} label={t.navDoctors} layoutGroup={idSuffix} onClick={() => navigateTo('doctors')} />
            )}
          </nav>

          {(canSeeInvoices || canSeeInventory || canSeeAccounting) && (
            <nav className={`space-y-1.5 ${collapsed ? 'flex flex-col items-center pt-2 border-t border-[var(--border-hairline)]' : ''}`}>
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                  {t.navFinance}
                </p>
              )}
              {canSeeInvoices && (
                <SidebarButton active={activeNav === 'invoices'} collapsed={collapsed} icon={Receipt} label={t.navInvoices} layoutGroup={idSuffix} onClick={() => navigateTo('invoices')} />
              )}
              {canSeeInventory && (
                <SidebarButton active={activeNav === 'inventory'} collapsed={collapsed} icon={Package} label={t.navInventory} layoutGroup={idSuffix} onClick={() => navigateTo('inventory')} />
              )}
              {canSeeAccounting && (
                <SidebarButton active={activeNav === 'accounting'} collapsed={collapsed} icon={ChartBar} label={t.navAccounting} layoutGroup={idSuffix} onClick={() => navigateTo('accounting')} />
              )}
              {canSeeAccounting && (
                <SidebarButton active={activeNav === 'commissions'} collapsed={collapsed} icon={Medal} label={t.navCommissions} layoutGroup={idSuffix} onClick={() => navigateTo('commissions')} />
              )}
            </nav>
          )}

          <nav className={`space-y-1.5 ${collapsed ? 'flex flex-col items-center pt-2 border-t border-[var(--border-hairline)]' : ''}`}>
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                {t.navSetup}
              </p>
            )}
            {canSeeLabSetup && (
              <SidebarButton active={activeNav === 'departments'} collapsed={collapsed} icon={FlowArrow} label={t.navDepartments} layoutGroup={idSuffix} onClick={() => navigateTo('departments')} />
            )}
            <SidebarButton active={activeNav === 'notifications'} collapsed={collapsed} icon={BellRinging} label={t.navNotifications} layoutGroup={idSuffix} onClick={() => navigateTo('notifications')} />
            <SidebarButton active={activeNav === 'data-transfer'} collapsed={collapsed} icon={Archive} label={t.navDataTransfer} layoutGroup={idSuffix} onClick={() => navigateTo('data-transfer')} />
            {isLabOwnerOnly && (
              <SidebarButton active={activeNav === 'lab-billing'} collapsed={collapsed} icon={Crown} label={t.navLabBilling} layoutGroup={idSuffix} onClick={() => navigateTo('lab-billing')} />
            )}
            <SidebarButton
              active={activeNav === 'lab-support'}
              collapsed={collapsed}
              icon={Headset}
              label={t.navLabSupport}
              layoutGroup={idSuffix}
              onClick={() => {
                setPrefillTicketSubject('')
                setPrefillTicketCategory('Technical')
                navigateTo('lab-support')
              }}
            />
            {canSeeLabSetup && (
              <SidebarButton active={activeNav === 'lab-profile'} collapsed={collapsed} icon={Buildings} label={t.navLabProfile} layoutGroup={idSuffix} onClick={() => navigateTo('lab-profile')} />
            )}
          </nav>
        </>
      )}
    </>
  )

  return (
    <div className="min-h-screen p-2.5 pb-24 sm:p-4 sm:pb-6 lg:p-5">
      <div className="mx-auto flex max-w-[1560px] gap-4">
        {/* Desktop Floating Glass Bento Sidebar */}
        <aside
          className={`bento-card sticky top-5 hidden h-[calc(100vh-2.5rem)] shrink-0 flex-col justify-between transition-[width,padding] duration-300 lg:flex ${
            railCollapsed ? 'w-[78px] px-2 py-4 items-center' : 'w-[264px] p-4'
          }`}
        >
          <div className={`w-full flex-1 overflow-y-auto no-scrollbar ${railCollapsed ? 'flex flex-col items-center space-y-3' : 'space-y-5 pe-0.5'}`}>
            <div
              className={`flex w-full items-center ${
                railCollapsed ? 'flex-col justify-center gap-2.5 pb-1' : 'justify-between gap-2 px-1'
              }`}
            >
              <div className={`flex items-center ${railCollapsed ? 'justify-center' : 'gap-2.5 overflow-hidden'}`}>
                <BrandMark size={railCollapsed ? 36 : 38} />
                {!railCollapsed && (
                  <div className="min-w-0 truncate">
                    <p className="font-display text-base font-bold leading-tight">
                      <BrandWordmark lang={lang} />
                    </p>
                    <p className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {t.brandSubtitle}
                    </p>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setRailCollapsed((prev) => !prev)}
                aria-label={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={railCollapsed ? (lang === 'ar' ? 'توسيع القائمة' : 'Expand sidebar') : lang === 'ar' ? 'تصغير القائمة' : 'Collapse sidebar'}
                className="btn-surface flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl"
                style={{ color: 'var(--ink-muted)' }}
              >
                <CaretLeft
                  weight="bold"
                  size={14}
                  className={`transition-transform duration-200 ${
                    railCollapsed ? 'rotate-180 rtl:rotate-0' : 'rtl:rotate-180'
                  }`}
                />
              </button>
            </div>

            {canCreateCase && (
              <button
                type="button"
                onClick={() => navigateTo('new-case')}
                title={t.navNewCase}
                aria-label={t.navNewCase}
                className={`btn-coral flex cursor-pointer items-center justify-center rounded-2xl text-sm font-bold ${
                  railCollapsed ? 'h-11 w-11 p-0' : 'w-full gap-2 px-3.5 py-2.5'
                }`}
              >
                <Plus weight="bold" size={18} className="shrink-0" />
                {!railCollapsed && <span>{t.navNewCase}</span>}
              </button>
            )}

            {renderNavGroups(railCollapsed, 'desktop')}
          </div>

          {railCollapsed ? (
            <div className="mt-3 flex flex-col items-center gap-2 border-t pt-3 w-full" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                onClick={() => void logout()}
                title={`${t.logout} (${user?.fullName ?? ''})`}
                aria-label={t.logout}
                className="btn-surface flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl"
                style={{ color: 'var(--accent-coral-ink)' }}
              >
                <SignOut weight="duotone" size={18} />
              </button>
            </div>
          ) : (
            <div
              className="mt-4 w-full rounded-2xl border p-3 transition-all duration-200 hover:border-[var(--border-hover)]"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="mb-2 flex items-center gap-2.5">
                <LabLogo size={36} />
                <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold">{labDisplayName}</p>
                <p className="mt-0.5 truncate text-[11px] font-medium" style={{ color: 'var(--brand-teal-ink)' }}>
                  {user?.fullName} · {roleLabel}
                </p>
                {user?.specialtyLabel && (
                  <p className="mt-0.5 truncate text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {user.specialtyLabel}
                  </p>
                )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="btn-surface flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-bold"
                style={{ color: 'var(--accent-coral-ink)' }}
              >
                <SignOut weight="duotone" size={15} />
                <span>{t.logout}</span>
              </button>
            </div>
          )}
        </aside>

        {/* Main Content Workspace */}
        <div className="min-w-0 flex-1 space-y-3.5 sm:space-y-4">
          {/* Responsive Top Utility Header with Universal Search + Live Notification Bell */}
          <header className="bento-card relative z-20 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open menu"
                className="btn-surface flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl lg:hidden"
              >
                <List weight="bold" size={20} />
              </button>
              <LabLogo
                size={40}
                fallback={
                  <div className="hidden sm:block lg:hidden shrink-0">
                    <BrandMark size={34} />
                  </div>
                }
              />
              <div className="min-w-0">
                <h1 className="font-display truncate text-base font-bold sm:text-xl">{pageTitleMap[activeNav]}</h1>
                <p className="hidden truncate text-xs md:block" style={{ color: 'var(--ink-muted)' }}>
                  {isPlatformTeam
                    ? lang === 'ar'
                      ? `${labDisplayName} — إدارة المعامل والمالية والمدفوعات وتذاكر الدعم`
                      : `${labDisplayName} — SaaS Control, Finance, Payments & Support Desk`
                    : isScopedTech && user?.specialtyLabel
                      ? `${labDisplayName} — ${user.specialtyLabel}`
                      : labDisplayName}
                </p>
                <p className="truncate text-[10px] md:hidden" style={{ color: 'var(--ink-muted)' }}>
                  {labDisplayName}
                </p>
              </div>
            </div>

            {/* Universal Global Search Bar — Available for EVERY User (Platform & Labs)! */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="btn-surface hidden min-w-[200px] flex-1 cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-2 text-xs md:flex md:max-w-sm xl:max-w-md"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <MagnifyingGlass weight="duotone" size={17} className="shrink-0" style={{ color: 'var(--brand-teal-ink)' }} />
                <span className="truncate">
                  {isPlatformTeam
                    ? lang === 'ar' ? 'ابحث باسم المعمل، صاحب المعمل، رقم عملية دفع، أو تذكرة...' : 'Search labs, owners, payments, tickets...'
                    : t.searchPlaceholder}
                </span>
              </span>
              <kbd
                dir="ltr"
                className="font-mono-code hidden shrink-0 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[10px] font-semibold lg:inline"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-solid)' }}
              >
                Ctrl K
              </kbd>
            </button>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Quick Barcode/QR Scanner Button — Desktop Header (moved into Mobile Sidebar on <lg) */}
              {!isPlatformTeam && (
                <button
                  type="button"
                  onClick={() => setQuickScanOpen(true)}
                  title={pickLang(lang, 'مسح باركود / QR علبة الحالة', 'Quick Barcode / QR Scan', 'Scanner code-barres / QR')}
                  className="btn-surface hidden lg:inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-bold"
                >
                  <Barcode weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
                  <span className="hidden xl:inline">{pickLang(lang, 'مسح باركود', 'Quick Scan', 'Scanner QR')}</span>
                </button>
              )}

              {/* Universal Live Notifications Center */}
              <NotificationBell
                lang={lang}
                onSelectNotification={handleNotificationClick}
                onViewAll={!isPlatformTeam ? () => navigateTo('notifications') : undefined}
              />

              {canToggleFinancePrivacy && (
                <button
                  type="button"
                  onClick={() => {
                    if (financeLocked) {
                      setFinanceUnlockOpen(true)
                    } else {
                      setPersistedFinanceLocked(true)
                    }
                  }}
                  title={financeLocked ? t.financeLockOn : t.financeLockOff}
                  className="btn-surface hidden lg:inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold"
                  style={{
                    backgroundColor: financeLocked ? 'var(--bg-coral-tint)' : undefined,
                    borderColor: financeLocked ? 'var(--accent-coral)' : undefined,
                    color: financeLocked ? 'var(--accent-coral-ink)' : undefined,
                  }}
                >
                  {financeLocked ? <EyeSlash weight="duotone" size={17} /> : <Eye weight="duotone" size={17} />}
                  <span className="hidden xl:inline">{financeLocked ? t.financeLockOn : t.financeLockOff}</span>
                </button>
              )}

              <div className="hidden lg:inline-flex h-9 items-center overflow-hidden rounded-2xl border" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <span className="px-2" style={{ color: 'var(--brand-teal-ink)' }}><Translate weight="duotone" size={15} /></span>
                {(['ar', 'en', 'fr'] as Lang[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className="h-full cursor-pointer px-2 text-[11px] font-bold uppercase transition"
                    style={{
                      backgroundColor: lang === code ? 'var(--brand-teal-solid)' : 'transparent',
                      color: lang === code ? '#FFFFFF' : 'var(--ink-secondary)',
                    }}
                  >
                    {code === 'ar' ? 'ع' : code.toUpperCase()}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                aria-label="Toggle theme"
                className="btn-surface hidden lg:inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3.5 text-xs font-semibold"
              >
                {theme === 'light' ? (
                  <>
                    <MoonStars weight="duotone" size={17} />
                    <span>{t.themeDark}</span>
                  </>
                ) : (
                  <>
                    <SunHorizon weight="duotone" size={17} className="text-[#FF7043]" />
                    <span>{t.themeLight}</span>
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Interactive GitHub Pages Preview Notice — ONLY compiled when VITE_DEMO_PREVIEW=true */}
          {IS_DEMO_PREVIEW && (
            <div
              className="bento-card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[11px]"
              style={{
                backgroundColor: 'var(--bg-teal-tint)',
                borderColor: 'var(--brand-teal)',
                color: 'var(--brand-teal-ink)',
              }}
            >
              <span className="font-bold">
                {lang === 'ar'
                  ? 'معاينة تفاعلية كاملة (بيانات تجريبية داخل المتصفح) — جرّب كل الشاشات بحرية، ويمكنك الخروج للتبديل بين حسابات المعمل وصاحب المشروع.'
                  : 'Full Interactive Preview (In-Browser Demo Data) — Explore all screens freely or sign out to switch roles.'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await resetDemoPreview()
                    window.location.reload()
                  }}
                  className="btn-surface cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-bold"
                >
                  {lang === 'ar' ? 'إعادة ضبط البيانات' : 'Reset Demo Data'}
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="btn-coral cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-bold"
                >
                  {lang === 'ar' ? 'تبديل الدور / الحساب' : 'Switch Role'}
                </button>
              </div>
            </div>
          )}

          {/* Smart 1-Tap Mobile PWA Install Banner (Android Chrome + iOS Safari) */}
          <PwaInstallBanner lang={lang} />

          {/* Platform Broadcast Announcements Banner for Labs */}
          {!isPlatformTeam && visibleBroadcasts.length > 0 && (
            <div className="space-y-2">
              {visibleBroadcasts.slice(0, 2).map((b) => (
                <div
                  key={b.id}
                  className="bento-card flex items-start justify-between gap-3 px-4 py-2.5 text-xs"
                  style={{
                    backgroundColor:
                      b.severity === 'Warning'
                        ? 'var(--bg-coral-tint)'
                        : b.severity === 'Success'
                          ? 'var(--semantic-success-bg)'
                          : 'var(--bg-teal-tint)',
                    borderColor:
                      b.severity === 'Warning'
                        ? 'var(--accent-coral)'
                        : b.severity === 'Success'
                          ? 'var(--semantic-success)'
                          : 'var(--brand-teal)',
                  }}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Megaphone
                      weight="duotone"
                      size={18}
                      className="mt-0.5 shrink-0"
                      style={{
                        color:
                          b.severity === 'Warning'
                            ? 'var(--accent-coral-ink)'
                            : b.severity === 'Success'
                              ? 'var(--semantic-success)'
                              : 'var(--brand-teal-ink)',
                      }}
                    />
                    <div className="min-w-0">
                      <p className="font-bold">{b.title}</p>
                      <p className="text-[11px] opacity-90">{b.message}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss announcement"
                    onClick={() => setDismissedBroadcastIds((prev) => [...prev, b.id])}
                    className="btn-surface flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Live Subscription Countdown Strip — STRICTLY visible ONLY to LabOwner & LabManager (NOT Supervisor!) */}
          {showSubscriptionCountdown && user?.subscription && (
            <SubscriptionCountdownBanner lang={lang} subscription={user.subscription} />
          )}

          {/* Result of a Paymob checkout after the hosted payment page sends the browser back */}
          {!isPlatformTeam && <PaymobReturnNotice lang={lang} />}

          {/* Email confirmation: the result of an emailed link, or a reminder with a resend button */}
          <EmailVerifyLinkNotice lang={lang} />
          {!isPlatformTeam && <EmailUnverifiedBanner lang={lang} />}

          {/* Fast Zero-Lag Page Container */}
          <main className="min-w-0">
            <Suspense fallback={<ViewLoadingFallback />}>
              <div key={activeNav}>
                {activeNav === 'dashboard' && canSeeDashboard && (
                  <DashboardView
                    lang={lang}
                    financeLocked={effectiveFinanceLocked}
                    onOpenNewCase={() => navigateTo('new-case')}
                    onOpenCase={openCaseById}
                    onOpenDoctor={openDoctorById}
                    onOpenInventory={() => navigateTo('inventory')}
                    onOpenDispatch={canAssignTech ? () => navigateTo('dispatch') : undefined}
                  />
                )}
                {activeNav === 'new-case' && canCreateCase && (
                  <NewCaseView lang={lang} onCaseCreated={openCaseById} />
                )}
                {activeNav === 'cases' && !isPlatformTeam && (
                  <CasesView
                    lang={lang}
                    financeLocked={effectiveFinanceLocked}
                    initialCaseId={deepCaseId}
                    onClearInitialCase={() => setDeepCaseId(null)}
                    onOpenNewCase={() => navigateTo('new-case')}
                  />
                )}
                {activeNav === 'production' && !isPlatformTeam && (
                  <ProductionBoardView lang={lang} initialMode="stages" onOpenCase={openCaseById} />
                )}
                {activeNav === 'departments' && canSeeLabSetup && (
                  <DepartmentsAndWorkflowsView lang={lang} />
                )}
                {activeNav === 'dept-dashboard' && !isPlatformTeam && (
                  <DepartmentDashboardView lang={lang} onOpenCase={openCaseById} />
                )}
                {activeNav === 'outsourcing' && !isPlatformTeam && (
                  <OutsourcingView lang={lang} canPay={canSeeAccounting} />
                )}
                {activeNav === 'remakes' && !isPlatformTeam && (
                  <RemakesView lang={lang} canManageSettings={isOwnerOrManager} onOpenCase={openCaseById} />
                )}
                {activeNav === 'notifications' && !isPlatformTeam && (
                  <NotificationsView lang={lang} canManageReminders={isOwnerOrManager} onSelectNotification={handleNotificationClick} />
                )}
                {activeNav === 'data-transfer' && !isPlatformTeam && (
                  <DataTransferView lang={lang} canImport={isOwnerOrManager} isLabOwner={isLabOwnerOnly} />
                )}
                {activeNav === 'dispatch' && canAssignTech && (
                  <ProductionBoardView lang={lang} initialMode="dispatch" onOpenCase={openCaseById} />
                )}
                {activeNav === 'doctors' && canSeeDoctors && (
                  <DoctorsView
                    lang={lang}
                    financeLocked={effectiveFinanceLocked}
                    initialDoctorId={deepDoctorId}
                    onOpenCase={openCaseById}
                  />
                )}
                {activeNav === 'invoices' && canSeeInvoices && (
                  <InvoicesView lang={lang} financeLocked={effectiveFinanceLocked} />
                )}
                {activeNav === 'inventory' && canSeeInventory && (
                  <InventoryView lang={lang} financeLocked={effectiveFinanceLocked} />
                )}
                {activeNav === 'milling' && canSeeMilling && <MillingView lang={lang} canManageBlocks={canManageBlocks} />}
                {activeNav === 'accounting' && canSeeAccounting && (
                  <AccountingView lang={lang} financeLocked={effectiveFinanceLocked} />
                )}
                {activeNav === 'commissions' && canSeeAccounting && (
                  <TechniciansPayrollView lang={lang} financeLocked={effectiveFinanceLocked} />
                )}
                {activeNav === 'lab-billing' && isLabOwnerOnly && (
                  <LabBillingView
                    lang={lang}
                    onContactBillingSupport={(subject) => {
                      setPrefillTicketSubject(subject)
                      setPrefillTicketCategory('Billing')
                      navigateTo('lab-support')
                    }}
                  />
                )}
                {activeNav === 'lab-support' && !isPlatformTeam && (
                  <SupportTicketsView
                    lang={lang}
                    mode="lab"
                    initialSubject={prefillTicketSubject}
                    initialCategory={prefillTicketCategory}
                  />
                )}
                {activeNav === 'lab-profile' && canSeeLabSetup && <LabProfileView lang={lang} />}

                {/* Platform CEO & Unified Admin Control Center Views */}
                {activeNav === 'ceo-dashboard' && canSeeCeoDash && (
                  <CeoDashboardView lang={lang} financeLocked={effectiveFinanceLocked} onNavigate={navigateTo} />
                )}
                {activeNav === 'platform-finance' && canSeePlatformFinance && (
                  <PlatformFinanceView lang={lang} financeLocked={effectiveFinanceLocked} />
                )}
                {activeNav === 'admin-tenants' && canSeeTenants && (
                  <AdminTenantsView
                    lang={lang}
                    section="tenants"
                    initialTenantId={deepTenantId}
                    onClearInitialTenant={() => setDeepTenantId(null)}
                  />
                )}
                {activeNav === 'platform-tickets' && canSeePlatformTickets && (
                  <SupportTicketsView lang={lang} mode="platform" />
                )}
                {activeNav === 'platform-messages' && canSeePlatformTickets && <ContactMessagesView lang={lang} />}
                {activeNav === 'platform-grace' && canSeeGrace && (
                  <AdminTenantsView lang={lang} section="grace" />
                )}
                {activeNav === 'lab-approvals' && canApproveLabs && <LabApprovalsView lang={lang} />}
                {activeNav === 'platform-promos' && canSeePromos && (
                  <AdminTenantsView lang={lang} section="promos" />
                )}
                {activeNav === 'platform-broadcasts' && canSeeBroadcasts && (
                  <AdminTenantsView lang={lang} section="broadcasts" />
                )}
                {activeNav === 'platform-staff' && canSeePlatformStaff && (
                  <AdminTenantsView lang={lang} section="staff" />
                )}
                {activeNav === 'platform-audit' && canSeePlatformAudit && (
                  <AdminTenantsView lang={lang} section="audit" />
                )}
                {activeNav === 'platform-health' && isCeo && (
                  <SystemHealthView lang={lang} />
                )}
              </div>
            </Suspense>

            <SiteFooter lang={lang} variant="compact" />
          </main>
        </div>
      </div>

      {/* Native Mobile & Tablet Slide-Over Navigation Drawer (<lg) */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex bg-black/55 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileDrawerOpen(false)}
          >
            <motion.aside
              initial={{ x: lang === 'ar' ? 280 : -280 }}
              animate={{ x: 0 }}
              exit={{ x: lang === 'ar' ? 280 : -280 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="bento-card flex h-full w-[285px] max-w-[85vw] flex-col justify-between rounded-none rounded-e-3xl p-4"
            >
              <div className="space-y-4 overflow-y-auto no-scrollbar">
                <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div className="flex items-center gap-2.5">
                    <BrandMark size={36} />
                    <div>
                      <p className="font-display text-base font-bold leading-tight">
                        <BrandWordmark lang={lang} />
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.brandSubtitle}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
                  >
                    <X weight="bold" size={15} />
                  </button>
                </div>

                {canCreateCase && (
                  <button
                    type="button"
                    onClick={() => navigateTo('new-case')}
                    className="btn-coral flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold"
                  >
                    <Plus weight="bold" size={16} />
                    <span>{t.navNewCase}</span>
                  </button>
                )}

                {renderNavGroups(false, 'mobile-drawer')}

                {/* Quick Tools & App Settings inside Mobile Sidebar Drawer */}
                <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
                  <p className="px-2 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                    {pickLang(lang, 'الأدوات السريعة والإعدادات', 'Quick Tools & Preferences', 'Outils rapides et préférences')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false)
                        setSearchOpen(true)
                      }}
                      className="btn-surface flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold"
                    >
                      <MagnifyingGlass weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
                      <span>{pickLang(lang, 'بحث شامل', 'Search', 'Rechercher')}</span>
                    </button>

                    {!isPlatformTeam && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileDrawerOpen(false)
                          setQuickScanOpen(true)
                        }}
                        className="btn-surface flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold"
                      >
                        <Barcode weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
                        <span>{pickLang(lang, 'مسح باركود', 'Scan QR', 'Scanner QR')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={cycleLang}
                      className="btn-surface flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold"
                    >
                      <Translate weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
                      <span>{lang === 'ar' ? 'EN / FR' : lang === 'en' ? 'Français (FR)' : 'العربية'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                      className="btn-surface flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold"
                    >
                      {theme === 'light' ? (
                        <>
                          <MoonStars weight="duotone" size={16} />
                          <span>{t.themeDark}</span>
                        </>
                      ) : (
                        <>
                          <SunHorizon weight="duotone" size={16} className="text-[#FF7043]" />
                          <span>{t.themeLight}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {canToggleFinancePrivacy && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false)
                        if (financeLocked) {
                          setFinanceUnlockOpen(true)
                        } else {
                          setPersistedFinanceLocked(true)
                        }
                      }}
                      className="btn-surface flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
                      style={{
                        backgroundColor: financeLocked ? 'var(--bg-coral-tint)' : undefined,
                        borderColor: financeLocked ? 'var(--accent-coral)' : undefined,
                        color: financeLocked ? 'var(--accent-coral-ink)' : undefined,
                      }}
                    >
                      {financeLocked ? <EyeSlash weight="duotone" size={17} /> : <Eye weight="duotone" size={17} />}
                      <span>{financeLocked ? t.financeLockOn : t.financeLockOff}</span>
                    </button>
                  )}
                </div>
              </div>

              <div
                className="mt-4 rounded-2xl border p-3"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <p className="truncate text-xs font-bold">{labDisplayName}</p>
                <p className="mt-0.5 truncate text-[11px] font-medium" style={{ color: 'var(--brand-teal-ink)' }}>
                  {user?.fullName} · {roleLabel}
                </p>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="btn-surface mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold"
                  style={{ color: 'var(--accent-coral-ink)' }}
                >
                  <SignOut weight="duotone" size={16} />
                  <span>{t.logout}</span>
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Native iOS/Android Style Fixed Bottom Tab Bar on Mobile (<sm) — Solid surface (no heavy blur repaint) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t px-2 py-1.5 shadow-lg sm:hidden"
        style={{
          backgroundColor: 'var(--bg-surface-solid)',
          borderColor: 'var(--border-hairline)',
          paddingBottom: 'max(0.45rem, env(safe-area-inset-bottom))',
        }}
      >
        <div className="mx-auto flex max-w-md items-center justify-around">
          {isPlatformTeam ? (
            <>
              {canSeeCeoDash && (
                <BottomTab active={activeNav === 'ceo-dashboard'} icon={ChartLineUp} label="CEO" onClick={() => navigateTo('ceo-dashboard')} />
              )}
              {canSeePlatformFinance && (
                <BottomTab active={activeNav === 'platform-finance'} icon={Coins} label={lang === 'ar' ? 'المالية' : 'Finance'} onClick={() => navigateTo('platform-finance')} />
              )}
              {canSeePlatformTickets && (
                <BottomTab active={activeNav === 'platform-tickets'} icon={Ticket} label={lang === 'ar' ? 'الدعم' : 'Tickets'} onClick={() => navigateTo('platform-tickets')} />
              )}
              {canSeeTenants && !canSeeCeoDash && (
                <BottomTab active={activeNav === 'admin-tenants'} icon={ShieldCheck} label={lang === 'ar' ? 'المعامل' : 'Labs'} onClick={() => navigateTo('admin-tenants')} />
              )}
              <BottomTab active={mobileDrawerOpen} icon={List} label={lang === 'ar' ? 'المزيد' : 'More'} onClick={() => setMobileDrawerOpen(true)} />
            </>
          ) : (
            <>
              {canSeeDashboard && (
                <BottomTab active={activeNav === 'dashboard'} icon={SquaresFour} label={pickLang(lang, 'الرئيسية', 'Home', 'Accueil')} onClick={() => navigateTo('dashboard')} />
              )}
              <BottomTab active={activeNav === 'cases'} icon={FileText} label={isScopedTech ? pickLang(lang, 'مهامي', 'Tasks', 'Tâches') : pickLang(lang, 'الحالات', 'Cases', 'Cas')} onClick={() => navigateTo('cases')} />
              {canCreateCase && (
                <button
                  type="button"
                  onClick={() => navigateTo('new-case')}
                  aria-label={t.navNewCase}
                  className="btn-coral -mt-5 flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl shadow-lg"
                >
                  <Plus weight="bold" size={22} />
                </button>
              )}
              <BottomTab
                active={activeNav === 'dispatch' || activeNav === 'production'}
                icon={canAssignTech ? UsersThree : Kanban}
                label={canAssignTech ? pickLang(lang, 'التوزيع', 'Dispatch', 'Répartition') : pickLang(lang, 'الإنتاج', 'Board', 'Production')}
                onClick={() => navigateTo(canAssignTech ? 'dispatch' : 'production')}
              />
              <BottomTab active={mobileDrawerOpen} icon={List} label={pickLang(lang, 'المزيد', 'More', 'Plus')} onClick={() => setMobileDrawerOpen(true)} />
            </>
          )}
        </div>
      </nav>

      {/* Universal Live Global Command Search Modal (Ctrl+K — Platform & ALL Lab Users!) */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-3 pt-16 sm:p-4 sm:pt-20 backdrop-blur-md"
            onClick={() => setSearchOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="bento-card w-full max-w-xl p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <MagnifyingGlass weight="duotone" size={18} style={{ color: 'var(--brand-teal)' }} />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isPlatformTeam
                      ? lang === 'ar' ? 'ابحث باسم المعمل، صاحب المعمل، رقم إيصال، أو تذكرة دعم...' : 'Search lab, owner, receipt ref, ticket...'
                      : t.searchPlaceholder
                  }
                  className="w-full bg-transparent text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="mt-3 max-h-[60vh] space-y-3 overflow-y-auto text-xs">
                {searchQuery.trim().length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)' }}>
                    {isPlatformTeam
                      ? lang === 'ar'
                        ? 'اكتب اسم معمل، اسم صاحب المعمل، رقم إيصال تحويل (IPN-)، أو رقم تذكرة (TKT-)...'
                        : 'Type a lab name, owner name, transfer ref, or ticket #...'
                      : lang === 'ar'
                        ? 'ابحث في الحالات، الـ Remake، الدكاترة، الفواتير، خامات المخزن، الموردين، وتذاكر الدعم...'
                        : 'Search cases, Remakes, doctors, invoices, warehouse materials, suppliers, and support tickets...'}
                  </p>
                ) : isPlatformTeam ? (
                  platformSearchQuery.isLoading ? (
                    <p style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'جاري البحث...' : 'Searching...'}</p>
                  ) : (
                    <>
                      {(platformSearchQuery.data?.labs ?? []).length > 0 && (
                        <SearchSection
                          title={lang === 'ar' ? 'المعامل (ملف 360°)' : 'Laboratories (360°)'}
                          hits={platformSearchQuery.data!.labs}
                          onSelect={(hit) => openTenant360(hit.id)}
                        />
                      )}
                      {(platformSearchQuery.data?.payments ?? []).length > 0 && (
                        <SearchSection
                          title={lang === 'ar' ? 'المدفوعات' : 'Payments'}
                          hits={platformSearchQuery.data!.payments}
                          onSelect={() => {
                            navigateTo('platform-finance')
                            setSearchOpen(false)
                          }}
                        />
                      )}
                      {(platformSearchQuery.data?.tickets ?? []).length > 0 && (
                        <SearchSection
                          title={lang === 'ar' ? 'تذاكر الدعم الفني' : 'Support Tickets'}
                          hits={platformSearchQuery.data!.tickets}
                          onSelect={() => {
                            navigateTo('platform-tickets')
                            setSearchOpen(false)
                          }}
                        />
                      )}
                      {(platformSearchQuery.data?.staff ?? []).length > 0 && (
                        <SearchSection
                          title={lang === 'ar' ? 'فريق الإدارة' : 'Platform Staff'}
                          hits={platformSearchQuery.data!.staff}
                          onSelect={() => {
                            navigateTo('platform-staff')
                            setSearchOpen(false)
                          }}
                        />
                      )}
                      {(platformSearchQuery.data?.labs.length ?? 0) === 0 &&
                        (platformSearchQuery.data?.payments.length ?? 0) === 0 &&
                        (platformSearchQuery.data?.tickets.length ?? 0) === 0 &&
                        (platformSearchQuery.data?.staff.length ?? 0) === 0 && (
                          <p style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'لا توجد نتائج مطابقة.' : 'No matching results.'}</p>
                        )}
                    </>
                  )
                ) : labSearchQuery.isLoading ? (
                  <p style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'جاري البحث...' : 'Searching...'}</p>
                ) : (
                  <>
                    {(labSearchQuery.data?.cases ?? []).length > 0 && (
                      <SearchSection
                        title={lang === 'ar' ? 'الحالات والـ Remake' : 'Cases & Remakes'}
                        hits={labSearchQuery.data!.cases}
                        onSelect={(hit) => openCaseById(hit.id)}
                      />
                    )}
                    {canSeeDoctors && (labSearchQuery.data?.doctors ?? []).length > 0 && (
                      <SearchSection
                        title={lang === 'ar' ? 'الدكاترة والفروع' : 'Doctors'}
                        hits={labSearchQuery.data!.doctors}
                        onSelect={(hit) => openDoctorById(hit.id)}
                      />
                    )}
                    {canSeeInvoices && (labSearchQuery.data?.invoices ?? []).length > 0 && (
                      <SearchSection
                        title={lang === 'ar' ? 'الفواتير' : 'Invoices'}
                        hits={labSearchQuery.data!.invoices}
                        onSelect={() => {
                          navigateTo('invoices')
                          setSearchOpen(false)
                        }}
                      />
                    )}
                    {canSeeInventory && (labSearchQuery.data?.materials ?? []).length > 0 && (
                      <SearchSection
                        title={lang === 'ar' ? 'خامات المخزن' : 'Warehouse Materials'}
                        hits={labSearchQuery.data!.materials!}
                        onSelect={() => {
                          navigateTo('inventory')
                          setSearchOpen(false)
                        }}
                      />
                    )}
                    {canSeeInventory && (labSearchQuery.data?.suppliers ?? []).length > 0 && (
                      <SearchSection
                        title={lang === 'ar' ? 'شركات الخامات والموردين' : 'Suppliers'}
                        hits={labSearchQuery.data!.suppliers!}
                        onSelect={() => {
                          navigateTo('inventory')
                          setSearchOpen(false)
                        }}
                      />
                    )}
                    {(labSearchQuery.data?.tickets ?? []).length > 0 && (
                      <SearchSection
                        title={lang === 'ar' ? 'تذاكر الدعم الفني' : 'Support Tickets'}
                        hits={labSearchQuery.data!.tickets!}
                        onSelect={() => {
                          navigateTo('lab-support')
                          setSearchOpen(false)
                        }}
                      />
                    )}
                    {(labSearchQuery.data?.cases.length ?? 0) === 0 &&
                      (labSearchQuery.data?.doctors.length ?? 0) === 0 &&
                      (labSearchQuery.data?.invoices.length ?? 0) === 0 &&
                      (labSearchQuery.data?.materials?.length ?? 0) === 0 &&
                      (labSearchQuery.data?.suppliers?.length ?? 0) === 0 &&
                      (labSearchQuery.data?.tickets?.length ?? 0) === 0 && (
                        <p style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'لا توجد نتائج مطابقة.' : 'No matching results found.'}</p>
                      )}
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lazy Quick Barcode / QR Scanner Modal */}
      {quickScanOpen && !isPlatformTeam && (
        <Suspense fallback={null}>
          <QuickScanModal
            lang={lang}
            onOpenCase={(id) => openCaseById(id)}
            onClose={() => setQuickScanOpen(false)}
          />
        </Suspense>
      )}


      {/* Backend-Verified Password Modal to Reveal Hidden Financial Numbers */}
      {financeUnlockOpen && user && (
        <Suspense fallback={null}>
          <FinanceUnlockModal
            lang={lang}
            userEmail={user.email}
            userFullName={user.fullName}
            roleLabel={roleLabel}
            onUnlocked={() => {
              setPersistedFinanceLocked(false)
              setFinanceUnlockOpen(false)
            }}
            onClose={() => setFinanceUnlockOpen(false)}
          />
        </Suspense>
      )}
    </div>
  )
}

function SearchSection({
  title,
  hits,
  onSelect,
}: {
  title: string
  hits: SearchHit[]
  onSelect: (hit: SearchHit) => void
}) {
  return (
    <div className="space-y-1">
      <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--ink-muted)' }}>
        {title}
      </p>
      {hits.map((hit) => (
        <button
          key={hit.id}
          type="button"
          onClick={() => onSelect(hit)}
          className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-start transition hover:bg-[var(--bg-surface-hover)]"
        >
          <span className="min-w-0">
            <strong className="block truncate">{hit.title}</strong>
            <span className="block truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {hit.subtitle}
            </span>
          </span>
          {hit.badge && (
            <span
              className="ms-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: hit.badge === 'Remake' ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)',
                color: hit.badge === 'Remake' ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)',
              }}
            >
              {hit.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

function SidebarButton({
  active,
  collapsed,
  icon: Icon,
  label,
  layoutGroup,
  onClick,
}: {
  active: boolean
  collapsed: boolean
  icon: PhosphorIcon
  label: string
  layoutGroup: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-label={label}
      className={`group relative flex cursor-pointer items-center rounded-2xl text-xs font-semibold transition-colors ${
        collapsed ? 'h-11 w-11 justify-center p-0' : 'w-full gap-2.5 px-3 py-2.5'
      } ${!active ? 'hover:bg-[var(--bg-surface-hover)]' : ''}`}
      style={{ color: active ? 'var(--nav-active-fg)' : 'var(--ink-secondary)' }}
    >
      {active && (
        <motion.span
          layoutId={`activeNavPill-${layoutGroup}`}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className="absolute inset-0 rounded-2xl"
          style={{ background: 'var(--nav-active-bg)', boxShadow: 'var(--nav-active-shadow)' }}
        />
      )}
      <Icon
        weight={active ? 'fill' : 'duotone'}
        size={collapsed ? 20 : 19}
        className="relative z-10 shrink-0 transition-transform duration-150 group-hover:scale-110"
      />
      {!collapsed && <span className="relative z-10 truncate">{label}</span>}
    </button>
  )
}

function BottomTab({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean
  icon: PhosphorIcon
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-[54px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 transition"
      style={{ color: active ? 'var(--brand-teal-ink)' : 'var(--ink-muted)' }}
    >
      <Icon weight={active ? 'fill' : 'duotone'} size={21} />
      <span className="text-[10px] font-bold leading-tight">{label}</span>
    </button>
  )
}

export default App
