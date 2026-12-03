import {
  Buildings,
  CaretLeft,
  ChartBar,
  Eye,
  EyeSlash,
  FileText,
  Kanban,
  MagnifyingGlass,
  MoonStars,
  Package,
  Palette,
  Plus,
  Receipt,
  ShieldCheck,
  SignOut,
  Sparkle,
  SquaresFour,
  Stethoscope,
  SunHorizon,
  Translate,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { authedJson } from './api/client'
import { ROLE_LABELS } from './api/enums'
import { BrandMark } from './components/BrandMark'
import { canRoleViewSubscription, SubscriptionCountdownBanner } from './components/SubscriptionCountdownBanner'
import { useAuth } from './context/AuthContext'
import { translations, type Lang, type NavKey, type Theme } from './i18n/translations'
import { AccountingView } from './views/AccountingView'
import { AdminTenantsView } from './views/AdminTenantsView'
import { AuthView } from './views/AuthView'
import { CasesView } from './views/CasesView'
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
  const [financeLocked, setFinanceLocked] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [deepCaseId, setDeepCaseId] = useState<string | null>(null)
  const [deepDoctorId, setDeepDoctorId] = useState<string | null>(null)

  const t = translations[lang]

  // Role & Granular Permissions
  const isPlatformAdmin = user?.role === 'PlatformAdmin'
  const isOwnerOrManager = user?.role === 'LabOwner' || user?.role === 'LabManager'
  const isScopedTech = user?.role === 'Technician' || Boolean(user?.permissions?.onlyAssignedCases)
  const canCreateCase =
    !isPlatformAdmin &&
    (isOwnerOrManager || user?.role === 'Supervisor' || user?.role === 'Receptionist' || Boolean(user?.permissions?.canCreateCases))
  const canSeeDoctors =
    !isPlatformAdmin &&
    (isOwnerOrManager || user?.role === 'Supervisor' || user?.role === 'Receptionist' || user?.role === 'Accountant' || Boolean(user?.permissions?.canManageDoctors))
  const canSeeInvoices =
    !isPlatformAdmin &&
    (isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.permissions?.canManageInvoices))
  const canSeeInventory =
    !isPlatformAdmin &&
    (isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.permissions?.canManageInventory))
  const canSeeAccounting =
    !isPlatformAdmin &&
    (isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.permissions?.canViewFinance))
  const canSeeLabSetup = !isPlatformAdmin && (isOwnerOrManager || Boolean(user?.permissions?.canManageCatalog))
  const canSeeDashboard = !isPlatformAdmin && !isScopedTech
  const canSeePrices =
    isPlatformAdmin || isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.canViewPrices || user?.permissions?.canViewPrices)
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

  // Auto-land PlatformAdmin on Subscriptions Panel, scoped technicians on My Tasks, owners/managers on Dashboard
  useEffect(() => {
    if (!user) return
    if (isPlatformAdmin) {
      setActiveNav('admin-tenants')
    } else if (isScopedTech) {
      setActiveNav('cases')
    } else {
      setActiveNav('dashboard')
    }
  }, [user?.userId, isPlatformAdmin, isScopedTech])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (isAuthenticated) setSearchOpen((prev) => !prev)
      }
      if (e.key === 'Escape') setSearchOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isAuthenticated])

  const liveSearchQuery = useQuery({
    queryKey: ['global-search', searchQuery],
    queryFn: () => authedJson<GlobalSearchResult>(`/api/v1/cases/search?q=${encodeURIComponent(searchQuery.trim())}`),
    enabled: isAuthenticated && searchOpen && searchQuery.trim().length >= 1,
  })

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

  const openCaseById = (id: string) => {
    setDeepCaseId(id)
    setActiveNav('cases')
    setSearchOpen(false)
  }

  const openDoctorById = (id: string) => {
    setDeepDoctorId(id)
    setActiveNav('doctors')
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
    'admin-tenants': t.navAdminTenants,
  }

  const allowedNavKeys: NavKey[] = isPlatformAdmin
    ? ['admin-tenants', 'design-system']
    : [
        ...(canSeeDashboard ? (['dashboard'] as NavKey[]) : []),
        ...(canCreateCase ? (['new-case'] as NavKey[]) : []),
        'cases',
        'production',
        ...(canSeeDoctors ? (['doctors'] as NavKey[]) : []),
        ...(canSeeInvoices ? (['invoices'] as NavKey[]) : []),
        ...(canSeeInventory ? (['inventory'] as NavKey[]) : []),
        ...(canSeeAccounting ? (['accounting'] as NavKey[]) : []),
        ...(canSeeLabSetup ? (['lab-profile'] as NavKey[]) : []),
        ...(!isScopedTech ? (['design-system'] as NavKey[]) : []),
      ]

  const labDisplayName =
    lang === 'ar'
      ? user?.labNameAr || t.labWorkspace
      : user?.labNameEn || t.labWorkspace

  const roleMeta = user?.role ? ROLE_LABELS[user.role] : null
  const roleLabel = roleMeta ? (lang === 'ar' ? roleMeta.ar : roleMeta.en) : user?.role

  return (
    <div className="min-h-screen p-3 sm:p-5">
      <div className="mx-auto flex max-w-[1560px] gap-4">
        {/* Floating Glass Bento Sidebar */}
        <aside
          className={`bento-card sticky top-5 hidden h-[calc(100vh-2.5rem)] shrink-0 flex-col justify-between p-4 transition-all duration-300 lg:flex ${
            railCollapsed ? 'w-[86px]' : 'w-[264px]'
          }`}
        >
          <div className="space-y-5 overflow-y-auto pe-0.5">
            {/* Brand Header */}
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <BrandMark size={38} />
                {!railCollapsed && (
                  <div className="truncate">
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
                aria-label="Toggle sidebar"
                className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl"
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

            {/* Satin Coral CTA Button (only if user can create cases) */}
            {canCreateCase && (
              <button
                type="button"
                onClick={() => setActiveNav('new-case')}
                className="btn-coral flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-bold"
              >
                <Plus weight="bold" size={16} className="shrink-0" />
                {!railCollapsed && <span>{t.navNewCase}</span>}
              </button>
            )}

            {/* Platform Admin Navigation */}
            {isPlatformAdmin ? (
              <nav className="space-y-1">
                {!railCollapsed && (
                  <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                    {lang === 'ar' ? 'إدارة المنصة (SaaS)' : 'Platform SaaS Admin'}
                  </p>
                )}
                <SidebarButton active={activeNav === 'admin-tenants'} collapsed={railCollapsed} icon={ShieldCheck} label={t.navAdminTenants} onClick={() => setActiveNav('admin-tenants')} />
                <SidebarButton active={activeNav === 'design-system'} collapsed={railCollapsed} icon={Palette} label={t.navDesignSystem} onClick={() => setActiveNav('design-system')} />
              </nav>
            ) : (
              <>
                {/* Operations Group */}
                <nav className="space-y-1">
                  {!railCollapsed && (
                    <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                      {t.navOperations}
                    </p>
                  )}
                  {canSeeDashboard && (
                    <SidebarButton active={activeNav === 'dashboard'} collapsed={railCollapsed} icon={SquaresFour} label={t.navDashboard} onClick={() => setActiveNav('dashboard')} />
                  )}
                  {canCreateCase && (
                    <SidebarButton active={activeNav === 'new-case'} collapsed={railCollapsed} icon={Sparkle} label={t.navNewCase} onClick={() => setActiveNav('new-case')} />
                  )}
                  <SidebarButton active={activeNav === 'cases'} collapsed={railCollapsed} icon={FileText} label={isScopedTech ? t.navMyTasks : t.navCases} onClick={() => setActiveNav('cases')} />
                  <SidebarButton active={activeNav === 'production'} collapsed={railCollapsed} icon={Kanban} label={t.navProduction} onClick={() => setActiveNav('production')} />
                  {canSeeDoctors && (
                    <SidebarButton active={activeNav === 'doctors'} collapsed={railCollapsed} icon={Stethoscope} label={t.navDoctors} onClick={() => setActiveNav('doctors')} />
                  )}
                </nav>

                {/* Finance & Warehouse Group */}
                {(canSeeInvoices || canSeeInventory || canSeeAccounting) && (
                  <nav className="space-y-1">
                    {!railCollapsed && (
                      <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                        {t.navFinance}
                      </p>
                    )}
                    {canSeeInvoices && (
                      <SidebarButton active={activeNav === 'invoices'} collapsed={railCollapsed} icon={Receipt} label={t.navInvoices} onClick={() => setActiveNav('invoices')} />
                    )}
                    {canSeeInventory && (
                      <SidebarButton active={activeNav === 'inventory'} collapsed={railCollapsed} icon={Package} label={t.navInventory} onClick={() => setActiveNav('inventory')} />
                    )}
                    {canSeeAccounting && (
                      <SidebarButton active={activeNav === 'accounting'} collapsed={railCollapsed} icon={ChartBar} label={t.navAccounting} onClick={() => setActiveNav('accounting')} />
                    )}
                  </nav>
                )}

                {/* Lab Setup & Brand */}
                {(canSeeLabSetup || !isScopedTech) && (
                  <nav className="space-y-1">
                    {!railCollapsed && (
                      <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                        {t.navSetup}
                      </p>
                    )}
                    {canSeeLabSetup && (
                      <SidebarButton active={activeNav === 'lab-profile'} collapsed={railCollapsed} icon={Buildings} label={t.navLabProfile} onClick={() => setActiveNav('lab-profile')} />
                    )}
                    {!isScopedTech && (
                      <SidebarButton active={activeNav === 'design-system'} collapsed={railCollapsed} icon={Palette} label={t.navDesignSystem} onClick={() => setActiveNav('design-system')} />
                    )}
                  </nav>
                )}
              </>
            )}
          </div>

          {/* Active Lab Tenant Card + User Role/Specialty + Logout */}
          <div
            className="mt-4 rounded-2xl border p-3 transition-all duration-200 hover:border-[var(--border-hover)]"
            style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
          >
            {!railCollapsed && (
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
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="btn-surface flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-bold"
              style={{ color: 'var(--accent-coral-ink)' }}
            >
              <SignOut weight="duotone" size={15} />
              {!railCollapsed && <span>{t.logout}</span>}
            </button>
          </div>
        </aside>

        {/* Main Content Workspace */}
        <div className="min-w-0 flex-1 space-y-5">
          {/* Top Utility Header */}
          <header className="bento-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="lg:hidden">
                <BrandMark size={36} />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold sm:text-xl">{pageTitleMap[activeNav]}</h1>
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {labDisplayName} — {isScopedTech && user?.specialtyLabel ? user.specialtyLabel : t.phaseBanner}
                </p>
              </div>
            </div>

            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="btn-surface flex min-w-[230px] flex-1 cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs md:max-w-md"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <MagnifyingGlass weight="duotone" size={17} className="shrink-0" style={{ color: 'var(--brand-teal-ink)' }} />
                <span className="truncate">{t.searchPlaceholder}</span>
              </span>
              <kbd
                dir="ltr"
                className="font-mono-code hidden shrink-0 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[10px] font-semibold sm:inline"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-solid)' }}
              >
                Ctrl K
              </kbd>
            </button>

            {/* Right Utility Controls */}
            <div className="flex items-center gap-2">
              {canSeePrices && (
                <button
                  type="button"
                  onClick={() => setFinanceLocked((prev) => !prev)}
                  title={financeLocked ? t.financeLockOn : t.financeLockOff}
                  className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-semibold"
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
                className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold"
              >
                <Translate weight="duotone" size={17} style={{ color: 'var(--brand-teal-ink)' }} />
                {t.langSwitch}
              </button>

              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-semibold"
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

          {/* Live Subscription Countdown Strip — STRICTLY visible ONLY to LabOwner, LabManager & Supervisor */}
          {showSubscriptionCountdown && user?.subscription && (
            <SubscriptionCountdownBanner lang={lang} subscription={user.subscription} />
          )}

          {/* Mobile Quick Tabs */}
          <div className="flex gap-2 overflow-x-auto lg:hidden">
            {allowedNavKeys.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveNav(key)}
                className="shrink-0 cursor-pointer rounded-2xl px-3.5 py-2 text-xs font-bold transition-all"
                style={{
                  background: activeNav === key ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
                  color: activeNav === key ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                }}
              >
                {pageTitleMap[key]}
              </button>
            ))}
          </div>

          {/* Animated Page Transition Container */}
          <main>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeNav}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeNav === 'dashboard' && canSeeDashboard && (
                  <DashboardView
                    lang={lang}
                    financeLocked={effectiveFinanceLocked}
                    onOpenNewCase={() => setActiveNav('new-case')}
                    onOpenCase={openCaseById}
                    onOpenDoctor={openDoctorById}
                    onOpenInventory={() => setActiveNav('inventory')}
                  />
                )}
                {activeNav === 'new-case' && canCreateCase && (
                  <NewCaseView lang={lang} onCaseCreated={openCaseById} />
                )}
                {activeNav === 'cases' && !isPlatformAdmin && (
                  <CasesView
                    lang={lang}
                    financeLocked={effectiveFinanceLocked}
                    initialCaseId={deepCaseId}
                    onClearInitialCase={() => setDeepCaseId(null)}
                    onOpenNewCase={() => setActiveNav('new-case')}
                  />
                )}
                {activeNav === 'production' && !isPlatformAdmin && <ProductionBoardView lang={lang} onOpenCase={openCaseById} />}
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
                {activeNav === 'admin-tenants' && isPlatformAdmin && <AdminTenantsView lang={lang} />}
                {activeNav === 'design-system' && <DesignSystemView lang={lang} />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Live Global Command Search Modal (Ctrl+K) */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-20 backdrop-blur-md"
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
                <kbd dir="ltr" className="font-mono-code rounded-lg border px-2 py-0.5 text-[10px] font-semibold" style={{ borderColor: 'var(--border-strong)' }}>
                  ESC
                </kbd>
              </div>

              <div className="mt-3 max-h-[360px] space-y-3 overflow-y-auto text-xs">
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
                              setActiveNav('invoices')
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
  onClick,
}: {
  active: boolean
  collapsed: boolean
  icon: PhosphorIcon
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-xs font-semibold transition-colors ${
        collapsed ? 'justify-center' : ''
      } ${!active ? 'hover:bg-[var(--bg-surface-hover)]' : ''}`}
      style={{ color: active ? 'var(--nav-active-fg)' : 'var(--ink-secondary)' }}
    >
      {active && (
        <motion.span
          layoutId="activeNavPill"
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className="absolute inset-0 rounded-2xl"
          style={{ background: 'var(--nav-active-bg)', boxShadow: 'var(--nav-active-shadow)' }}
        />
      )}
      <Icon
        weight={active ? 'fill' : 'duotone'}
        size={19}
        className="relative z-10 shrink-0 transition-transform duration-150 group-hover:scale-110"
      />
      {!collapsed && <span className="relative z-10 truncate">{label}</span>}
    </button>
  )
}

export default App
