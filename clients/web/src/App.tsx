import {
  Buildings,
  CaretLeft,
  ChartBar,
  ChartLineUp,
  Eye,
  EyeSlash,
  FileText,
  Headset,
  Kanban,
  List,
  MagnifyingGlass,
  Megaphone,
  MoonStars,
  Package,
  Palette,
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
  Translate,
  UsersThree,
  X,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { authedJson, type PlatformAnnouncementItem } from './api/client'
import { isPlatformRole, ROLE_LABELS } from './api/enums'
import { BrandMark } from './components/BrandMark'
import { canRoleViewSubscription, SubscriptionCountdownBanner } from './components/SubscriptionCountdownBanner'
import { useAuth } from './context/AuthContext'
import { translations, type Lang, type NavKey, type Theme } from './i18n/translations'
import { AccountingView } from './views/AccountingView'
import { AdminTenantsView } from './views/AdminTenantsView'
import { AuthView } from './views/AuthView'
import { CasesView } from './views/CasesView'
import { CeoDashboardView } from './views/CeoDashboardView'
import { DashboardView } from './views/DashboardView'
import { DesignSystemView } from './views/DesignSystemView'
import { DoctorsView } from './views/DoctorsView'
import { InventoryView } from './views/InventoryView'
import { InvoicesView } from './views/InvoicesView'
import { LabProfileView } from './views/LabProfileView'
import { NewCaseView } from './views/NewCaseView'
import { ProductionBoardView } from './views/ProductionBoardView'

interface SearchHit {
  id: string
  title: string
  subtitle: string
  kind: string
  badge?: string | null
}

interface GlobalSearchResult {
  cases: SearchHit[]
  doctors: SearchHit[]
  invoices: SearchHit[]
}

export function App() {
  const { isAuthenticated, user, logout } = useAuth()
  const [lang, setLang] = useState<Lang>('ar')
  const [theme, setTheme] = useState<Theme>('light')
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard')
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [financeLocked, setFinanceLocked] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [deepCaseId, setDeepCaseId] = useState<string | null>(null)
  const [deepDoctorId, setDeepDoctorId] = useState<string | null>(null)
  const [dismissedBroadcastIds, setDismissedBroadcastIds] = useState<string[]>([])

  const t = translations[lang]

  // Role & Granular Permissions (Platform Team vs Laboratory Team)
  const isPlatformTeam = isPlatformRole(user?.role)
  const isCeo = user?.role === 'PlatformAdmin'
  const pPerms = user?.platformPermissions
  const canSeeCeoDash = isCeo || Boolean(pPerms?.canViewCeoAnalytics)
  const canSeeReceipts = isCeo || Boolean(pPerms?.canApprovePayments)
  const canSeeTenants =
    isCeo ||
    Boolean(pPerms?.canManageTenants || pPerms?.canApproveGraceRequests || pPerms?.canViewCeoAnalytics || pPerms?.canApprovePayments)
  const canSeeGrace = isCeo || Boolean(pPerms?.canApproveGraceRequests || pPerms?.canManageTenants)
  const canSeePromos = isCeo || Boolean(pPerms?.canManagePromoCodes)
  const canSeeBroadcasts = isCeo || Boolean(pPerms?.canSendBroadcasts)
  const canSeePlatformStaff = isCeo || Boolean(pPerms?.canManagePlatformStaff)
  const canSeePlatformAudit = isCeo || Boolean(pPerms?.canViewAuditLogs)

  const isOwnerOrManager = user?.role === 'LabOwner' || user?.role === 'LabManager'
  const isScopedTech = user?.role === 'Technician' || Boolean(user?.permissions?.onlyAssignedCases)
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
  const canSeeLabSetup = !isPlatformTeam && (isOwnerOrManager || Boolean(user?.permissions?.canManageCatalog))
  const canSeeDashboard = !isPlatformTeam && !isScopedTech
  const canSeePrices =
    isPlatformTeam || isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.canViewPrices || user?.permissions?.canViewPrices)
  const effectiveFinanceLocked = financeLocked || !canSeePrices
  const showSubscriptionCountdown = canRoleViewSubscription(user?.role) && Boolean(user?.subscription)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.title = lang === 'ar' ? 'Dent ERP — إدارة معامل الأسنان' : 'Dent ERP — Dental Lab Operations'
  }, [lang])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    if (!user) return
    if (isPlatformTeam) {
      if (canSeeCeoDash) setActiveNav('ceo-dashboard')
      else if (canSeeReceipts && !pPerms?.canManageTenants) setActiveNav('platform-receipts')
      else if (pPerms?.canManageTenants) setActiveNav('admin-tenants')
      else if (canSeeGrace) setActiveNav('platform-grace')
      else setActiveNav('admin-tenants')
    } else if (isScopedTech) {
      setActiveNav('cases')
    } else {
      setActiveNav('dashboard')
    }
    setMobileDrawerOpen(false)
  }, [user?.userId, isPlatformTeam, isScopedTech, canSeeCeoDash, canSeeReceipts, canSeeGrace, pPerms?.canManageTenants])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (isAuthenticated && !isPlatformTeam) setSearchOpen((prev) => !prev)
      }
      if (e.key === 'Escape') {
        setSearchOpen(false)
        setMobileDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isAuthenticated, isPlatformTeam])

  const liveSearchQuery = useQuery({
    queryKey: ['global-search', searchQuery],
    queryFn: () => authedJson<GlobalSearchResult>(`/api/v1/cases/search?q=${encodeURIComponent(searchQuery.trim())}`),
    enabled: isAuthenticated && !isPlatformTeam && searchOpen && searchQuery.trim().length >= 1,
  })

  const labBroadcastsQuery = useQuery({
    queryKey: ['lab-active-announcements', user?.tenantId],
    queryFn: () => authedJson<PlatformAnnouncementItem[]>('/api/v1/lab/announcements/active'),
    enabled: isAuthenticated && !isPlatformTeam && Boolean(user?.tenantId),
    staleTime: 60_000,
  })

  const visibleBroadcasts = (labBroadcastsQuery.data ?? []).filter((a) => !dismissedBroadcastIds.includes(a.id))

  if (!isAuthenticated) {
    return (
      <AuthView
        lang={lang}
        theme={theme}
        onToggleLang={() => setLang((p) => (p === 'ar' ? 'en' : 'ar'))}
        onToggleTheme={() => setTheme((p) => (p === 'light' ? 'dark' : 'light'))}
      />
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

  const pageTitleMap: Record<NavKey, string> = {
    dashboard: t.navDashboard,
    'new-case': t.navNewCase,
    cases: isScopedTech ? t.navMyTasks : t.navCases,
    production: t.navProduction,
    doctors: t.navDoctors,
    invoices: t.navInvoices,
    inventory: t.navInventory,
    accounting: t.navAccounting,
    'lab-profile': t.navLabProfile,
    'design-system': t.navDesignSystem,
    'ceo-dashboard': t.navCeoDashboard,
    'platform-receipts': t.navPlatformReceipts,
    'admin-tenants': t.navAdminTenants,
    'platform-grace': t.navPlatformGrace,
    'platform-promos': t.navPlatformPromos,
    'platform-broadcasts': t.navPlatformBroadcasts,
    'platform-staff': t.navPlatformStaff,
    'platform-audit': t.navPlatformAudit,
  }

  const labDisplayName = isPlatformTeam
    ? lang === 'ar'
      ? 'مركز إدارة منصة Dent ERP'
      : 'Dent ERP Platform Control Center'
    : lang === 'ar'
      ? user?.labNameAr || t.labWorkspace
      : user?.labNameEn || t.labWorkspace

  const roleMeta = user?.role ? ROLE_LABELS[user.role] : null
  const roleLabel = roleMeta ? (lang === 'ar' ? roleMeta.ar : roleMeta.en) : user?.role

  // Shared navigation groups renderer (used in Desktop Sidebar AND Mobile/Tablet Slide-Over Drawer)
  const renderNavGroups = (collapsed: boolean, idSuffix: string) => (
    <>
      {isPlatformTeam ? (
        <>
          <nav className={`space-y-1.5 ${collapsed ? 'flex flex-col items-center' : ''}`}>
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                {lang === 'ar' ? 'قيادة وإدارة المنصة' : 'Platform Control'}
              </p>
            )}
            {canSeeCeoDash && (
              <SidebarButton active={activeNav === 'ceo-dashboard'} collapsed={collapsed} icon={ChartLineUp} label={t.navCeoDashboard} layoutGroup={idSuffix} onClick={() => navigateTo('ceo-dashboard')} />
            )}
            {canSeeReceipts && (
              <SidebarButton active={activeNav === 'platform-receipts'} collapsed={collapsed} icon={Receipt} label={t.navPlatformReceipts} layoutGroup={idSuffix} onClick={() => navigateTo('platform-receipts')} />
            )}
            {canSeeTenants && (
              <SidebarButton active={activeNav === 'admin-tenants'} collapsed={collapsed} icon={ShieldCheck} label={t.navAdminTenants} layoutGroup={idSuffix} onClick={() => navigateTo('admin-tenants')} />
            )}
            {canSeeGrace && (
              <SidebarButton active={activeNav === 'platform-grace'} collapsed={collapsed} icon={Headset} label={t.navPlatformGrace} layoutGroup={idSuffix} onClick={() => navigateTo('platform-grace')} />
            )}
          </nav>

          {(canSeePromos || canSeeBroadcasts || canSeePlatformStaff || canSeePlatformAudit) && (
            <nav className={`space-y-1.5 ${collapsed ? 'flex flex-col items-center pt-2 border-t border-[var(--border-hairline)]' : ''}`}>
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                  {lang === 'ar' ? 'العروض والرقابة والفريق' : 'Growth & Governance'}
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
            <SidebarButton active={activeNav === 'production'} collapsed={collapsed} icon={Kanban} label={t.navProduction} layoutGroup={idSuffix} onClick={() => navigateTo('production')} />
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
            </nav>
          )}

          {(canSeeLabSetup || !isScopedTech) && (
            <nav className={`space-y-1.5 ${collapsed ? 'flex flex-col items-center pt-2 border-t border-[var(--border-hairline)]' : ''}`}>
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                  {t.navSetup}
                </p>
              )}
              {canSeeLabSetup && (
                <SidebarButton active={activeNav === 'lab-profile'} collapsed={collapsed} icon={Buildings} label={t.navLabProfile} layoutGroup={idSuffix} onClick={() => navigateTo('lab-profile')} />
              )}
              {!isScopedTech && (
                <SidebarButton active={activeNav === 'design-system'} collapsed={collapsed} icon={Palette} label={t.navDesignSystem} layoutGroup={idSuffix} onClick={() => navigateTo('design-system')} />
              )}
            </nav>
          )}
        </>
      )}
    </>
  )

  return (
    <div className="min-h-screen p-2.5 pb-24 sm:p-4 sm:pb-6 lg:p-5">
      <div className="mx-auto flex max-w-[1560px] gap-4">
        {/* Desktop Floating Glass Bento Sidebar — Perfect Expanded & Collapsed Rail Geometry */}
        <aside
          className={`bento-card sticky top-5 hidden h-[calc(100vh-2.5rem)] shrink-0 flex-col justify-between transition-[width,padding] duration-300 lg:flex ${
            railCollapsed ? 'w-[78px] px-2 py-4 items-center' : 'w-[264px] p-4'
          }`}
        >
          <div className={`w-full flex-1 overflow-y-auto no-scrollbar ${railCollapsed ? 'flex flex-col items-center space-y-3' : 'space-y-5 pe-0.5'}`}>
            {/* Brand Header: Stacks vertically when collapsed so BrandMark & Toggle NEVER clip or squish! */}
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
                      Dent <span style={{ color: 'var(--brand-teal)' }}>ERP</span>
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
                title={railCollapsed ? (lang === 'ar' ? 'توسيع القائمة' : 'Expand sidebar') : (lang === 'ar' ? 'تصغير القائمة' : 'Collapse sidebar')}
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

            {/* Satin Coral CTA Button — Perfect centered 44x44 squircle when collapsed */}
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

            {/* Navigation Groups */}
            {renderNavGroups(railCollapsed, 'desktop')}
          </div>

          {/* Active Lab Tenant Card + Logout — Clean centered icon when collapsed */}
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
              <div className="mb-2">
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
          {/* Responsive Top Utility Header (Clean Native Mobile Header + Rich Desktop Header) */}
          <header className="bento-card flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
            {/* Start: Mobile Menu Button + Title */}
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open menu"
                className="btn-surface flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl lg:hidden"
              >
                <List weight="bold" size={20} />
              </button>
              <div className="hidden sm:block lg:hidden shrink-0">
                <BrandMark size={34} />
              </div>
              <div className="min-w-0">
                <h1 className="font-display truncate text-base font-bold sm:text-xl">{pageTitleMap[activeNav]}</h1>
                <p className="hidden truncate text-xs md:block" style={{ color: 'var(--ink-muted)' }}>
                  {isPlatformTeam
                    ? lang === 'ar'
                      ? `${labDisplayName} — إدارة الاشتراكات والتحصيل والرقابة والصلاحيات`
                      : `${labDisplayName} — SaaS Subscriptions, Collections, Governance & RBAC`
                    : `${labDisplayName} — ${isScopedTech && user?.specialtyLabel ? user.specialtyLabel : t.phaseBanner}`}
                </p>
                <p className="truncate text-[10px] md:hidden" style={{ color: 'var(--ink-muted)' }}>
                  {labDisplayName}
                </p>
              </div>
            </div>

            {/* Center: Desktop/Tablet Search Bar */}
            {!isPlatformTeam && (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="btn-surface hidden min-w-[200px] flex-1 cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-2 text-xs md:flex md:max-w-sm xl:max-w-md"
                style={{ color: 'var(--ink-muted)' }}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <MagnifyingGlass weight="duotone" size={17} className="shrink-0" style={{ color: 'var(--brand-teal-ink)' }} />
                  <span className="truncate">{t.searchPlaceholder}</span>
                </span>
                <kbd
                  dir="ltr"
                  className="font-mono-code hidden shrink-0 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[10px] font-semibold lg:inline"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-solid)' }}
                >
                  Ctrl K
                </kbd>
              </button>
            )}

            {/* End: Compact Responsive Utility Controls */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {!isPlatformTeam && (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search"
                  className="btn-surface flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl md:hidden"
                >
                  <MagnifyingGlass weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
                </button>
              )}

              {canSeePrices && !isPlatformTeam && (
                <button
                  type="button"
                  onClick={() => setFinanceLocked((prev) => !prev)}
                  title={financeLocked ? t.financeLockOn : t.financeLockOff}
                  className="btn-surface inline-flex h-9 w-9 sm:w-auto cursor-pointer items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl sm:px-3 text-xs font-semibold"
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

              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
                className="btn-surface inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-xl sm:rounded-2xl px-2.5 sm:px-3.5 text-xs font-bold"
              >
                <Translate weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
                <span>{t.langSwitch}</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                aria-label="Toggle theme"
                className="btn-surface inline-flex h-9 w-9 sm:w-auto cursor-pointer items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl sm:px-3.5 text-xs font-semibold"
              >
                {theme === 'light' ? (
                  <>
                    <MoonStars weight="duotone" size={17} />
                    <span className="hidden sm:inline">{t.themeDark}</span>
                  </>
                ) : (
                  <>
                    <SunHorizon weight="duotone" size={17} className="text-[#FF7043]" />
                    <span className="hidden sm:inline">{t.themeLight}</span>
                  </>
                )}
              </button>
            </div>
          </header>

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

          {/* Live Subscription Countdown Strip — STRICTLY visible ONLY to LabOwner, LabManager & Supervisor */}
          {showSubscriptionCountdown && user?.subscription && (
            <SubscriptionCountdownBanner lang={lang} subscription={user.subscription} />
          )}

          {/* Animated Page Transition Container */}
          <main className="min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeNav}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeNav === 'dashboard' && canSeeDashboard && (
                  <DashboardView
                    lang={lang}
                    financeLocked={effectiveFinanceLocked}
                    onOpenNewCase={() => navigateTo('new-case')}
                    onOpenCase={openCaseById}
                    onOpenDoctor={openDoctorById}
                    onOpenInventory={() => navigateTo('inventory')}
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
                {activeNav === 'production' && !isPlatformTeam && <ProductionBoardView lang={lang} onOpenCase={openCaseById} />}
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
                {activeNav === 'accounting' && canSeeAccounting && (
                  <AccountingView lang={lang} financeLocked={effectiveFinanceLocked} />
                )}
                {activeNav === 'lab-profile' && canSeeLabSetup && <LabProfileView lang={lang} />}

                {/* Platform CEO & Admin Control Center Views */}
                {activeNav === 'ceo-dashboard' && canSeeCeoDash && (
                  <CeoDashboardView lang={lang} onNavigate={navigateTo} />
                )}
                {activeNav === 'platform-receipts' && canSeeReceipts && (
                  <AdminTenantsView lang={lang} section="receipts" />
                )}
                {activeNav === 'admin-tenants' && canSeeTenants && (
                  <AdminTenantsView lang={lang} section="tenants" />
                )}
                {activeNav === 'platform-grace' && canSeeGrace && (
                  <AdminTenantsView lang={lang} section="grace" />
                )}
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

                {activeNav === 'design-system' && <DesignSystemView lang={lang} />}
              </motion.div>
            </AnimatePresence>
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
                        Dent <span style={{ color: 'var(--brand-teal)' }}>ERP</span>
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

      {/* Native iOS/Android Style Fixed Bottom Tab Bar on Mobile (<sm / <md) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t px-2 py-1.5 backdrop-blur-xl sm:hidden"
        style={{
          backgroundColor: 'var(--bg-surface-1)',
          borderColor: 'var(--border-hairline)',
          paddingBottom: 'max(0.45rem, env(safe-area-inset-bottom))',
        }}
      >
        <div className="mx-auto flex max-w-md items-center justify-around">
          {isPlatformTeam ? (
            <>
              {canSeeCeoDash && (
                <BottomTab active={activeNav === 'ceo-dashboard'} icon={ChartLineUp} label={lang === 'ar' ? 'CEO' : 'CEO'} onClick={() => navigateTo('ceo-dashboard')} />
              )}
              {canSeeReceipts && (
                <BottomTab active={activeNav === 'platform-receipts'} icon={Receipt} label={lang === 'ar' ? 'الإيصالات' : 'Receipts'} onClick={() => navigateTo('platform-receipts')} />
              )}
              {canSeeTenants && (
                <BottomTab active={activeNav === 'admin-tenants'} icon={ShieldCheck} label={lang === 'ar' ? 'المعامل' : 'Labs'} onClick={() => navigateTo('admin-tenants')} />
              )}
              {canSeeGrace && !canSeeCeoDash && (
                <BottomTab active={activeNav === 'platform-grace'} icon={Headset} label={lang === 'ar' ? 'المهل' : 'Grace'} onClick={() => navigateTo('platform-grace')} />
              )}
              <BottomTab active={mobileDrawerOpen} icon={List} label={lang === 'ar' ? 'المزيد' : 'More'} onClick={() => setMobileDrawerOpen(true)} />
            </>
          ) : (
            <>
              {canSeeDashboard && (
                <BottomTab active={activeNav === 'dashboard'} icon={SquaresFour} label={lang === 'ar' ? 'الرئيسية' : 'Home'} onClick={() => navigateTo('dashboard')} />
              )}
              <BottomTab active={activeNav === 'cases'} icon={FileText} label={isScopedTech ? (lang === 'ar' ? 'مهامي' : 'Tasks') : lang === 'ar' ? 'الحالات' : 'Cases'} onClick={() => navigateTo('cases')} />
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
              <BottomTab active={activeNav === 'production'} icon={Kanban} label={lang === 'ar' ? 'الإنتاج' : 'Board'} onClick={() => navigateTo('production')} />
              <BottomTab active={mobileDrawerOpen} icon={List} label={lang === 'ar' ? 'المزيد' : 'More'} onClick={() => setMobileDrawerOpen(true)} />
            </>
          )}
        </div>
      </nav>

      {/* Live Global Command Search Modal (Ctrl+K) */}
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
                  placeholder={t.searchPlaceholder}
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
                    {lang === 'ar'
                      ? 'اكتب اسم المريض أو اسم الدكتور أو رقم الحالة (مثال: NL- أو أحمد)...'
                      : 'Type patient name, doctor name, or case # (e.g. NL- or Ahmed)...'}
                  </p>
                ) : liveSearchQuery.isLoading ? (
                  <p style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'جاري البحث...' : 'Searching...'}</p>
                ) : (
                  <>
                    {(liveSearchQuery.data?.cases ?? []).length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--ink-muted)' }}>
                          {lang === 'ar' ? 'الحالات' : 'Cases'}
                        </p>
                        {liveSearchQuery.data!.cases.map((hit) => (
                          <button
                            key={hit.id}
                            type="button"
                            onClick={() => openCaseById(hit.id)}
                            className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-start transition hover:bg-[var(--bg-surface-hover)]"
                          >
                            <span>
                              <strong className="block">{hit.title}</strong>
                              <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{hit.subtitle}</span>
                            </span>
                            {hit.badge && <span className="rounded-full px-2 py-0.5 text-[10px]" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>{hit.badge}</span>}
                          </button>
                        ))}
                      </div>
                    )}

                    {canSeeDoctors && (liveSearchQuery.data?.doctors ?? []).length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--ink-muted)' }}>
                          {lang === 'ar' ? 'الدكاترة' : 'Doctors'}
                        </p>
                        {liveSearchQuery.data!.doctors.map((hit) => (
                          <button
                            key={hit.id}
                            type="button"
                            onClick={() => openDoctorById(hit.id)}
                            className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-start transition hover:bg-[var(--bg-surface-hover)]"
                          >
                            <span>
                              <strong className="block">{hit.title}</strong>
                              <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{hit.subtitle}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {canSeeInvoices && (liveSearchQuery.data?.invoices ?? []).length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase" style={{ color: 'var(--ink-muted)' }}>
                          {lang === 'ar' ? 'الفواتير' : 'Invoices'}
                        </p>
                        {liveSearchQuery.data!.invoices.map((hit) => (
                          <button
                            key={hit.id}
                            type="button"
                            onClick={() => {
                              navigateTo('invoices')
                              setSearchOpen(false)
                            }}
                            className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-start transition hover:bg-[var(--bg-surface-hover)]"
                          >
                            <span>
                              <strong className="block">{hit.title}</strong>
                              <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{hit.subtitle}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {(liveSearchQuery.data?.cases.length ?? 0) === 0 &&
                      (liveSearchQuery.data?.doctors.length ?? 0) === 0 &&
                      (liveSearchQuery.data?.invoices.length ?? 0) === 0 && (
                        <p style={{ color: 'var(--ink-muted)' }}>
                          {lang === 'ar' ? 'لا توجد نتائج مطابقة.' : 'No matching results found.'}
                        </p>
                      )}
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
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
