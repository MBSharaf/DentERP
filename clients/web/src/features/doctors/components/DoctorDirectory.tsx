import { fmtMoney, pickLang } from '../../../api/enums'
import { FileXls, MagnifyingGlass, Plus, Stethoscope } from '../../../components/icons'
import { PaginationBar } from '../../../components/PaginationBar'
import { ListRowsSkeleton } from '../../../components/Skeleton'
import { Card } from '../../../components/ui/Card'
import type { Lang } from '../../../i18n/translations'
import { DOCTORS_PAGE_SIZE, type useDoctorsDirectory } from '../hooks/useDoctorsDirectory'
import type { DoctorSummaryDto } from '../types'

const SKELETON_ROWS = 5

interface DirectoryProps {
  lang: Lang
  financeLocked: boolean
  directory: ReturnType<typeof useDoctorsDirectory>
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  onExport: () => void
}

function SearchBox({ lang, value, onChange, tone }: { lang: Lang; value: string; onChange: (v: string) => void; tone: 'solid' | 'subtle' }) {
  return (
    <div
      className="flex flex-1 items-center gap-2 rounded-xl border px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--brand-teal)]"
      style={{ backgroundColor: tone === 'solid' ? 'var(--bg-surface-1)' : 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
    >
      <MagnifyingGlass size={15} style={{ color: 'var(--ink-muted)' }} />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={pickLang(lang, 'بحث بكود الدكتور أو الاسم أو العيادة أو الهاتف...', 'Search code, doctor, clinic, phone...')}
        aria-label={pickLang(lang, 'بحث في الدكاترة', 'Search doctors', 'Rechercher des dentistes')}
        className="w-full bg-transparent text-xs outline-none"
      />
    </div>
  )
}

function ExportButton({ lang, onExport, compact }: { lang: Lang; onExport: () => void; compact: boolean }) {
  const label = pickLang(lang, 'تصدير الدكاترة والفروع Excel', 'Export doctors & branches to Excel', 'Exporter dentistes et cabinets')
  return (
    <button
      type="button"
      onClick={onExport}
      title={label}
      aria-label={label}
      className="btn-surface inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold"
      style={{ color: 'var(--brand-teal-ink)' }}
    >
      <FileXls size={16} />
      {!compact && 'Excel'}
    </button>
  )
}

function AddButton({ lang, onAdd }: { lang: Lang; onAdd: () => void }) {
  return (
    <button type="button" onClick={onAdd} className="btn-coral inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold">
      <Plus size={13} />
      {pickLang(lang, 'إضافة دكتور', 'Add')}
    </button>
  )
}

function EmptyDirectory({ lang, isSearching }: { lang: Lang; isSearching: boolean }) {
  return (
    <p className="rounded-2xl border border-dashed px-3 py-6 text-center text-xs" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}>
      {isSearching
        ? pickLang(lang, 'مفيش دكتور بالاسم أو الكود ده.', 'No doctor matches this search.')
        : pickLang(lang, 'لسه مفيش دكاترة. اضغط «إضافة دكتور» عشان تبدأ.', 'No doctors yet. Press "Add" to add your first one.')}
    </p>
  )
}

function branchSuffix(lang: Lang, doctor: DoctorSummaryDto) {
  const extra = (doctor.clinics?.length ?? 0) - 1
  return extra > 0 ? pickLang(lang, ` (+${extra} فرع)`, ` (+${extra} branch)`) : ''
}

/** Phones and tablets: a search row and a horizontal strip of doctors, so the doctor's work is right below. */
export function DoctorMobileSwitcher({ lang, financeLocked, directory, selectedId, onSelect, onAdd, onExport }: DirectoryProps) {
  return (
    <div className="space-y-2 lg:hidden">
      <div className="flex items-center justify-between gap-2">
        <SearchBox lang={lang} value={directory.search} onChange={directory.setSearch} tone="solid" />
        {!financeLocked && <ExportButton lang={lang} onExport={onExport} compact />}
        <AddButton lang={lang} onAdd={onAdd} />
      </div>
      {!directory.isLoading && directory.doctors.length === 0 && <EmptyDirectory lang={lang} isSearching={directory.isSearching} />}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {directory.doctors.map((d) => {
          const active = d.id === selectedId
          return (
            <button
              key={d.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(d.id)}
              className="shrink-0 cursor-pointer rounded-2xl border px-3.5 py-2 text-start text-xs transition"
              style={{ backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-1)', borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)' }}
            >
              <p className="font-bold">{d.fullNameAr}</p>
              <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                {d.totalCasesCount} {pickLang(lang, 'حالة', 'cases')} · {financeLocked ? '•••' : fmtMoney(d.balanceDue, lang)}
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Desktop: the searchable, paginated list of doctors beside the selected doctor's workspace. */
export function DoctorDirectoryCard({ lang, financeLocked, directory, selectedId, onSelect, onAdd, onExport }: DirectoryProps) {
  return (
    <Card className="hidden space-y-3 p-4 lg:col-span-4 lg:block">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display flex items-center gap-2 text-base font-bold">
          <Stethoscope size={20} style={{ color: 'var(--brand-teal-ink)' }} />
          {pickLang(lang, `الدكاترة (${directory.totalCount})`, `Doctors (${directory.totalCount})`)}
        </h2>
        <div className="flex items-center gap-1.5">
          {!financeLocked && <ExportButton lang={lang} onExport={onExport} compact={false} />}
          <AddButton lang={lang} onAdd={onAdd} />
        </div>
      </div>

      <SearchBox lang={lang} value={directory.search} onChange={directory.setSearch} tone="subtle" />

      {directory.isLoading && <ListRowsSkeleton rows={SKELETON_ROWS} />}
      {!directory.isLoading && directory.doctors.length === 0 && <EmptyDirectory lang={lang} isSearching={directory.isSearching} />}
      <ul className="max-h-[620px] space-y-2 overflow-y-auto pe-0.5">
        {directory.doctors.map((d) => {
          const active = d.id === selectedId
          return (
            <li key={d.id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(d.id)}
                className="w-full cursor-pointer rounded-2xl border p-3 text-start transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-teal)]"
                style={{ backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)', borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)' }}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{d.fullNameAr}</span>
                  <span className="font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {d.code}
                  </span>
                </span>
                {d.defaultClinicName && (
                  <span className="block text-[11px] font-medium" style={{ color: 'var(--brand-teal-ink)' }}>
                    {d.defaultClinicName}
                    {branchSuffix(lang, d)}
                  </span>
                )}
                <span className="mt-0.5 block text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {d.phone} · {d.totalCasesCount} {pickLang(lang, 'حالة', 'cases')}
                  {d.uninvoicedCasesCount > 0 && (
                    <span style={{ color: 'var(--accent-coral-ink)' }}>
                      {' '}
                      · {d.uninvoicedCasesCount} {pickLang(lang, 'غير مفوترة', 'unbilled')}
                    </span>
                  )}
                </span>
                <span className={`font-num mt-1 block text-xs font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                  {pickLang(lang, 'الرصيد المستحق: ', 'Balance: ')}
                  {fmtMoney(d.balanceDue, lang)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <PaginationBar
        lang={lang}
        page={directory.page}
        pageSize={DOCTORS_PAGE_SIZE}
        totalCount={directory.totalCount}
        onPageChange={directory.setPage}
        isFetching={directory.isFetching}
      />
    </Card>
  )
}
