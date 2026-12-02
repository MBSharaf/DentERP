import {
  Building2,
  ChevronLeft,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Kanban,
  Languages,
  LayoutDashboard,
  Moon,
  Palette,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Stethoscope,
  Sun,
  Wallet,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { BrandMark } from './components/BrandMark'
import { translations, type Lang, type NavKey, type Theme } from './i18n/translations'
import { CaseWorkstationPreview } from './views/CaseWorkstationPreview'
import { DashboardPreview } from './views/DashboardPreview'
import { DesignSystemView } from './views/DesignSystemView'

export function App() {
  const [lang, setLang] = useState<Lang>('ar')
  const [theme, setTheme] = useState<Theme>('light')
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard')
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [financeLocked, setFinanceLocked] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const t = translations[lang]

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.title = lang === 'ar' ? 'Dent ERP — إدارة معامل الأسنان' : 'Dent ERP — Dental Lab Operations'
  }, [lang])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
      if (e.key === 'Escape') setSearchOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const upcomingItems = [
    { group: 'ops', icon: FileText, label: t.navCases, phase: '3' },
    { group: 'ops', icon: Kanban, label: t.navProduction, phase: '3' },
    { group: 'ops', icon: Stethoscope, label: t.navDoctors, phase: '2' },
    { group: 'fin', icon: Receipt, label: t.navInvoices, phase: '5' },
    { group: 'fin', icon: FileSpreadsheet, label: t.navStatements, phase: '6' },
    { group: 'fin', icon: Wallet, label: t.navExpenses, phase: '6' },
    { group: 'setup', icon: Building2, label: t.navLabProfile, phase: '2' },
  ]

  return (
    <div className="min-h-screen p-3 sm:p-5">
      <div className="mx-auto flex max-w-[1560px] gap-4">
        {/* Floating Rounded Bento Sidebar */}
        <aside
          className={`bento-card sticky top-5 hidden h-[calc(100vh-2.5rem)] shrink-0 flex-col justify-between p-4 transition-all duration-200 lg:flex ${
            railCollapsed ? 'w-[84px]' : 'w-[258px]'
          }`}
        >
          <div className="space-y-5 overflow-y-auto">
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
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border transition hover:border-[var(--brand-teal)]"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
              >
                <ChevronLeft
                  className={`h-4 w-4 transition-transform ${
                    railCollapsed ? 'rotate-180 rtl:rotate-0' : 'rtl:rotate-180'
                  }`}
                />
              </button>
            </div>

            {/* Quick Coral CTA Button */}
            <button
              type="button"
              onClick={() => setActiveNav('new-case')}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
              style={{ backgroundColor: 'var(--accent-coral)' }}
            >
              <Plus className="h-4 w-4 shrink-0" />
              {!railCollapsed && <span>{t.navNewCase}</span>}
            </button>

            {/* Operations Group */}
            <nav className="space-y-1">
              {!railCollapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                  {t.navOperations}
                </p>
              )}
              <SidebarButton
                active={activeNav === 'dashboard'}
                collapsed={railCollapsed}
                icon={LayoutDashboard}
                label={t.navDashboard}
                onClick={() => setActiveNav('dashboard')}
              />
              <SidebarButton
                active={activeNav === 'new-case'}
                collapsed={railCollapsed}
                icon={Sparkles}
                label={t.navNewCase}
                onClick={() => setActiveNav('new-case')}
              />
              {upcomingItems
                .filter((i) => i.group === 'ops')
                .map((item) => (
                  <SidebarLockedItem
                    key={item.label}
                    collapsed={railCollapsed}
                    icon={item.icon}
                    label={item.label}
                    badge={`${t.comingPhase} ${item.phase}`}
                  />
                ))}
            </nav>

            {/* Finance Group */}
            <nav className="space-y-1">
              {!railCollapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                  {t.navFinance}
                </p>
              )}
              {upcomingItems
                .filter((i) => i.group === 'fin')
                .map((item) => (
                  <SidebarLockedItem
                    key={item.label}
                    collapsed={railCollapsed}
                    icon={item.icon}
                    label={item.label}
                    badge={`${t.comingPhase} ${item.phase}`}
                  />
                ))}
            </nav>

            {/* Lab Setup & Brand */}
            <nav className="space-y-1">
              {!railCollapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                  {t.navSetup}
                </p>
              )}
              {upcomingItems
                .filter((i) => i.group === 'setup')
                .map((item) => (
                  <SidebarLockedItem
                    key={item.label}
                    collapsed={railCollapsed}
                    icon={item.icon}
                    label={item.label}
                    badge={`${t.comingPhase} ${item.phase}`}
                  />
                ))}
              <SidebarButton
                active={activeNav === 'design-system'}
                collapsed={railCollapsed}
                icon={Palette}
                label={t.navDesignSystem}
                onClick={() => setActiveNav('design-system')}
              />
            </nav>
          </div>

          {/* Active Tenant Badge */}
          {!railCollapsed && (
            <div
              className="mt-4 rounded-2xl border p-3"
              style={{
                backgroundColor: 'var(--bg-surface-2)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p className="truncate text-xs font-bold">{t.labWorkspace}</p>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--brand-teal-ink)' }}>
                {t.labTenantBadge}
              </p>
            </div>
          )}
        </aside>

        {/* Main Content Workspace */}
        <div className="min-w-0 flex-1 space-y-5">
          {/* Top Utility Header */}
          <header className="bento-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="lg:hidden">
                <BrandMark size={34} />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold sm:text-xl">
                  {activeNav === 'dashboard'
                    ? t.navDashboard
                    : activeNav === 'new-case'
                      ? t.navNewCase
                      : t.navDesignSystem}
                </h1>
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {t.phaseBanner}
                </p>
              </div>
            </div>

            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex min-w-[230px] flex-1 cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3.5 py-2 text-xs transition hover:border-[var(--brand-teal)] md:max-w-md"
              style={{
                backgroundColor: 'var(--bg-surface-2)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-muted)',
              }}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="h-4 w-4 shrink-0" />
                <span className="truncate">{t.searchPlaceholder}</span>
              </span>
              <kbd
                dir="ltr"
                className="font-mono-num hidden shrink-0 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold sm:inline"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Ctrl K
              </kbd>
            </button>

            {/* Right Utility Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFinanceLocked((prev) => !prev)}
                title={financeLocked ? t.financeLockOn : t.financeLockOff}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition"
                style={{
                  backgroundColor: financeLocked ? 'var(--bg-coral-tint)' : 'var(--bg-surface-2)',
                  borderColor: financeLocked ? 'var(--accent-coral)' : 'var(--border-hairline)',
                  color: financeLocked ? 'var(--accent-coral-ink)' : 'var(--ink-primary)',
                }}
              >
                {financeLocked ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                <span className="hidden xl:inline">
                  {financeLocked ? t.financeLockOn : t.financeLockOff}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition hover:border-[var(--brand-teal)]"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <Languages className="h-4 w-4" style={{ color: 'var(--brand-teal-ink)' }} />
                {t.langSwitch}
              </button>

              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition hover:border-[var(--brand-teal)]"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {theme === 'light' ? (
                  <>
                    <Moon className="h-4 w-4" />
                    <span className="hidden sm:inline">{t.themeDark}</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-4 w-4 text-[#FF5722]" />
                    <span className="hidden sm:inline">{t.themeLight}</span>
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Mobile Quick Tabs */}
          <div className="flex gap-2 overflow-x-auto lg:hidden">
            {(
              [
                ['dashboard', t.navDashboard],
                ['new-case', t.navNewCase],
                ['design-system', t.navDesignSystem],
              ] as [NavKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveNav(key)}
                className="shrink-0 cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
                style={{
                  backgroundColor: activeNav === key ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
                  color: activeNav === key ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Active Page View */}
          <main>
            {activeNav === 'dashboard' && (
              <DashboardPreview
                lang={lang}
                financeLocked={financeLocked}
                onOpenNewCase={() => setActiveNav('new-case')}
              />
            )}
            {activeNav === 'new-case' && <CaseWorkstationPreview lang={lang} />}
            {activeNav === 'design-system' && <DesignSystemView lang={lang} />}
          </main>
        </div>
      </div>

      {/* Global Command Search Modal (Ctrl+K) */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-20 backdrop-blur-xs"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="bento-card w-full max-w-lg p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <Search className="h-4 w-4" style={{ color: 'var(--brand-teal)' }} />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full bg-transparent text-sm outline-none"
              />
              <kbd dir="ltr" className="font-mono-num rounded border px-1.5 py-0.5 text-[10px]" style={{ borderColor: 'var(--border-strong)' }}>
                ESC
              </kbd>
            </div>
            <p className="mt-3 text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar'
                ? 'البحث الفوري في الحالات والدكاترة والمرضى سيتصل بقاعدة بيانات SQL Server في المرحلة 3.'
                : 'Live SQL Server search across cases, doctors, patients, and invoices connects in Phase 3.'}
            </p>
          </div>
        </div>
      )}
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
  icon: typeof LayoutDashboard
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-xs font-semibold transition ${
        collapsed ? 'justify-center' : ''
      }`}
      style={{
        backgroundColor: active ? 'var(--nav-active-bg)' : 'transparent',
        color: active ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
      }}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  )
}

function SidebarLockedItem({
  collapsed,
  icon: Icon,
  label,
  badge,
}: {
  collapsed: boolean
  icon: typeof LayoutDashboard
  label: string
  badge: string
}) {
  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs opacity-60 ${
        collapsed ? 'justify-center' : ''
      }`}
      style={{ color: 'var(--ink-muted)' }}
      title={`${label} (${badge})`}
    >
      <span className="flex items-center gap-2.5 truncate">
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">{label}</span>}
      </span>
      {!collapsed && (
        <span
          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
          style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
        >
          {badge}
        </span>
      )}
    </div>
  )
}

export default App
