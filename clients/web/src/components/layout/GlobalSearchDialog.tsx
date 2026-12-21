import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { authedJson, type PlatformGlobalSearchResult } from '../../api/client'
import { useDebounce } from '../../hooks/useDebounce'
import type { Lang, NavKey } from '../../i18n/translations'
import { MagnifyingGlass, X } from '../icons'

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

const SEARCH_DEBOUNCE_MS = 260

interface GlobalSearchDialogProps {
  open: boolean
  onClose: () => void
  lang: Lang
  isPlatformTeam: boolean
  placeholder: string
  onNavigate: (nav: NavKey) => void
  onOpenCase: (caseId: string) => void
  onOpenDoctor: (doctorId: string) => void
  /** Platform team only: opens a lab's 360° profile. */
  onOpenTenant: (tenantId: string) => void
  canSeeDoctors: boolean
  canSeeInvoices: boolean
  canSeeInventory: boolean
}

/** Ctrl+K search across the lab (cases, doctors, invoices...) or, for the platform team, across labs. */
export function GlobalSearchDialog({
  open,
  onClose,
  lang,
  isPlatformTeam,
  placeholder,
  onNavigate,
  onOpenCase,
  onOpenDoctor,
  onOpenTenant,
  canSeeDoctors,
  canSeeInvoices,
  canSeeInventory,
}: GlobalSearchDialogProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearchQuery = useDebounce(searchQuery, SEARCH_DEBOUNCE_MS)
  const hasTerm = debouncedSearchQuery.trim().length >= 1

  const labSearchQuery = useQuery({
    queryKey: ['global-search-lab', debouncedSearchQuery],
    queryFn: () => authedJson<LabGlobalSearchResult>(`/api/v1/cases/search?q=${encodeURIComponent(debouncedSearchQuery.trim())}`),
    enabled: open && !isPlatformTeam && hasTerm,
  })
  const platformSearchQuery = useQuery({
    queryKey: ['global-search-platform', debouncedSearchQuery],
    queryFn: () => authedJson<PlatformGlobalSearchResult>(`/api/v1/platform/search?q=${encodeURIComponent(debouncedSearchQuery.trim())}`),
    enabled: open && isPlatformTeam && hasTerm,
  })

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-3 pt-16 sm:p-4 sm:pt-20 backdrop-blur-md"
          onClick={() => onClose()}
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
              <MagnifyingGlass size={18} style={{ color: 'var(--brand-teal)' }} />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isPlatformTeam
                    ? lang === 'ar' ? 'ابحث باسم المعمل، صاحب المعمل، رقم إيصال، أو تذكرة دعم...' : 'Search lab, owner, receipt ref, ticket...'
                    : placeholder
                }
                className="w-full bg-transparent text-sm"
              />
              <button aria-label="إغلاق البحث · Close search"
                type="button"
                onClick={() => onClose()}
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
                        onSelect={(hit) => onOpenTenant(hit.id)}
                      />
                    )}
                    {(platformSearchQuery.data?.payments ?? []).length > 0 && (
                      <SearchSection
                        title={lang === 'ar' ? 'المدفوعات' : 'Payments'}
                        hits={platformSearchQuery.data!.payments}
                        onSelect={() => {
                          onNavigate('platform-finance')
                          onClose()
                        }}
                      />
                    )}
                    {(platformSearchQuery.data?.tickets ?? []).length > 0 && (
                      <SearchSection
                        title={lang === 'ar' ? 'تذاكر الدعم الفني' : 'Support Tickets'}
                        hits={platformSearchQuery.data!.tickets}
                        onSelect={() => {
                          onNavigate('platform-tickets')
                          onClose()
                        }}
                      />
                    )}
                    {(platformSearchQuery.data?.staff ?? []).length > 0 && (
                      <SearchSection
                        title={lang === 'ar' ? 'فريق الإدارة' : 'Platform Staff'}
                        hits={platformSearchQuery.data!.staff}
                        onSelect={() => {
                          onNavigate('platform-staff')
                          onClose()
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
                      onSelect={(hit) => onOpenCase(hit.id)}
                    />
                  )}
                  {canSeeDoctors && (labSearchQuery.data?.doctors ?? []).length > 0 && (
                    <SearchSection
                      title={lang === 'ar' ? 'الدكاترة والفروع' : 'Doctors'}
                      hits={labSearchQuery.data!.doctors}
                      onSelect={(hit) => onOpenDoctor(hit.id)}
                    />
                  )}
                  {canSeeInvoices && (labSearchQuery.data?.invoices ?? []).length > 0 && (
                    <SearchSection
                      title={lang === 'ar' ? 'الفواتير' : 'Invoices'}
                      hits={labSearchQuery.data!.invoices}
                      onSelect={() => {
                        onNavigate('invoices')
                        onClose()
                      }}
                    />
                  )}
                  {canSeeInventory && (labSearchQuery.data?.materials ?? []).length > 0 && (
                    <SearchSection
                      title={lang === 'ar' ? 'خامات المخزن' : 'Warehouse Materials'}
                      hits={labSearchQuery.data!.materials!}
                      onSelect={() => {
                        onNavigate('inventory')
                        onClose()
                      }}
                    />
                  )}
                  {canSeeInventory && (labSearchQuery.data?.suppliers ?? []).length > 0 && (
                    <SearchSection
                      title={lang === 'ar' ? 'شركات الخامات والموردين' : 'Suppliers'}
                      hits={labSearchQuery.data!.suppliers!}
                      onSelect={() => {
                        onNavigate('inventory')
                        onClose()
                      }}
                    />
                  )}
                  {(labSearchQuery.data?.tickets ?? []).length > 0 && (
                    <SearchSection
                      title={lang === 'ar' ? 'تذاكر الدعم الفني' : 'Support Tickets'}
                      hits={labSearchQuery.data!.tickets!}
                      onSelect={() => {
                        onNavigate('lab-support')
                        onClose()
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
