import { Cube, LinkSimple, MagnifyingGlass, Plus, X } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { SpotlightCard } from '../components/SpotlightCard'
import { useDebounce } from '../hooks/useDebounce'
import type { Lang } from '../i18n/translations'

// Matches Denttag.Domain.Entities.BlockTranslucency
const Translucency = { HtWhite: 0, StWhite: 1, Stc: 2, Multilayer: 3, ThreeDPro: 4, FourDPro: 5 } as const

// Matches Denttag.Domain.Entities.MillingBlockStatus
const BlockStatus = { InStock: 0, InUse: 1, Finished: 2 } as const

export const TRANSLUCENCY_OPTIONS = [
  { value: Translucency.HtWhite, label: 'HT White' },
  { value: Translucency.StWhite, label: 'ST White' },
  { value: Translucency.Stc, label: 'STC' },
  { value: Translucency.Multilayer, label: 'Multilayer' },
  { value: Translucency.ThreeDPro, label: '3D Pro' },
  { value: Translucency.FourDPro, label: '4D Pro' },
] as const

const SCALE_MIN = 1
const SCALE_MAX = 1.5
const SCALE_DECIMALS = 4
const TOAST_MS = 3500
const MIN_SEARCH_CHARS = 2

/** Keeps a left-to-right code intact inside Arabic text (Unicode LTR isolate). */
const ltr = (text: string) => `⁦${text}⁩`

export const VITA_SHADES = ['A1', 'A2', 'A3', 'A3.5', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D2', 'D3', 'D4', 'BL1', 'BL2', 'BL3', 'BL4']

const STATUS_META: Record<number, { ar: string; en: string; bg: string; fg: string }> = {
  [BlockStatus.InStock]: { ar: 'في المخزن', en: 'In stock', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  [BlockStatus.InUse]: { ar: 'قيد الاستخدام', en: 'In use', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
  [BlockStatus.Finished]: { ar: 'مخلّص', en: 'Finished', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-muted)' },
}

/** Text for an empty list: a loading mark while fetching, otherwise the localized empty message. */
function emptyText(isLoading: boolean, ar: boolean, arText: string, enText: string) {
  if (isLoading) return '…'
  return ar ? arText : enText
}

interface MillingBlockDto {
  id: string
  code: string
  blockName: string
  translucency: number
  scaleFactor: number
  vitaShade: string
  supplierName: string
  lotNumber?: string | null
  notes?: string | null
  status: number
  createdByName: string
  createdAtUtc: string
  casesCount: number
}

interface CaseBlockUsageDto {
  id: string
  caseId: string
  caseNumber: string
  patientName: string
  doctorName: string
  teethFdi?: string | null
  notes?: string | null
  linkedByName: string
  linkedAtUtc: string
}

interface CaseSummaryLite {
  id: string
  caseNumber: string
  patientName: string
  doctorNameAr: string
}

const fieldCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]'
const fieldStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }

function fmtDateTime(iso: string, lang: Lang) {
  return new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

export function MillingView({ lang, canManageBlocks }: { lang: Lang; canManageBlocks: boolean }) {
  const ar = lang === 'ar'
  const queryClient = useQueryClient()
  const [toast, setToast] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 280)
  const [form, setForm] = useState({ blockName: '', translucency: Translucency.Multilayer as number, scaleFactor: '1.2500', vitaShade: 'A2', lotNumber: '', notes: '' })
  const [linkBlock, setLinkBlock] = useState<MillingBlockDto | null>(null)
  const [openBlockId, setOpenBlockId] = useState<string | null>(null)

  const showToast = (m: string) => {
    setToast(m)
    window.setTimeout(() => setToast(null), TOAST_MS)
  }

  const blocksQuery = useQuery({
    queryKey: ['milling-blocks', debouncedSearch],
    queryFn: () =>
      authedJson<{ items: MillingBlockDto[] }>(`/api/v1/milling/blocks?pageSize=100${debouncedSearch.trim() ? `&search=${encodeURIComponent(debouncedSearch.trim())}` : ''}`),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      authedJson<MillingBlockDto>('/api/v1/milling/blocks', {
        method: 'POST',
        body: JSON.stringify({
          blockName: form.blockName,
          translucency: form.translucency,
          scaleFactor: Number(form.scaleFactor),
          vitaShade: form.vitaShade,
          lotNumber: form.lotNumber || null,
          notes: form.notes || null,
        }),
      }),
    onSuccess: (b) => {
      setForm((f) => ({ ...f, blockName: '', lotNumber: '', notes: '' }))
      void queryClient.invalidateQueries({ queryKey: ['milling-blocks'] })
      showToast(ar ? `تم تسجيل البلوك بالكود ${ltr(b.code)}` : `Block saved with code ${b.code}`)
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: number }) =>
      authedJson(`/api/v1/milling/blocks/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['milling-blocks'] }),
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const blocks = blocksQuery.data?.items ?? []
  const scaleOk = Number(form.scaleFactor) >= SCALE_MIN && Number(form.scaleFactor) <= SCALE_MAX

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-2xl border px-4 py-2.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}>
          {toast}
        </div>
      )}

      {canManageBlocks && (
        <SpotlightCard interactive={false} className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Cube weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
            <h2 className="text-sm font-bold">{ar ? 'إضافة بلوك للمخزن' : 'Add block to stock'}</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <div className="xl:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold">{ar ? 'اسم البلوك' : 'Block name'}</label>
              <input value={form.blockName} onChange={(e) => setForm({ ...form, blockName: e.target.value })} placeholder="Katana UTML" className={fieldCls} style={fieldStyle} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{ar ? 'الشفافية' : 'Translucency'}</label>
              <select value={form.translucency} onChange={(e) => setForm({ ...form, translucency: Number(e.target.value) })} className={fieldCls} style={fieldStyle}>
                {TRANSLUCENCY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{ar ? 'معامل الانكماش (Scale factor)' : 'Scale factor'}</label>
              <input type="number" step="0.0001" min={SCALE_MIN} max={SCALE_MAX} dir="ltr" value={form.scaleFactor} onChange={(e) => setForm({ ...form, scaleFactor: e.target.value })} className={fieldCls} style={fieldStyle} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{ar ? 'لون VITA' : 'VITA shade'}</label>
              <select value={form.vitaShade} onChange={(e) => setForm({ ...form, vitaShade: e.target.value })} className={fieldCls} style={fieldStyle}>
                {VITA_SHADES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{ar ? 'رقم اللوط (اختياري)' : 'Lot no. (optional)'}</label>
              <input value={form.lotNumber} onChange={(e) => setForm({ ...form, lotNumber: e.target.value })} dir="ltr" className={fieldCls} style={fieldStyle} />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {ar ? 'التاريخ والساعة والكود بيتسجلوا أوتوماتيك. الكود = التاريخ + اللون + اسم البلوك + رقم مسلسل مش بيتكرر.' : 'Date, time and code are generated automatically: date + shade + block name + a never-repeating serial.'}
            </p>
            <button
              type="button"
              disabled={!form.blockName.trim() || !scaleOk || createMutation.isPending}
              onClick={() => createMutation.mutate()}
              className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50"
            >
              <Plus weight="bold" size={14} />
              {ar ? 'حفظ البلوك' : 'Save block'}
            </button>
          </div>
        </SpotlightCard>
      )}

      <SpotlightCard interactive={false} className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <h2 className="text-sm font-bold">{ar ? 'مخزون البلوكات' : 'Block stock'}</h2>
          <div className="relative w-64">
            <MagnifyingGlass size={14} className="absolute top-1/2 -translate-y-1/2 ms-3" style={{ color: 'var(--ink-muted)' }} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={ar ? 'بحث بالكود أو الاسم أو اللون…' : 'Search code, name, shade…'} className={`${fieldCls} ps-8`} style={fieldStyle} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-start" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}>
                <th className="px-4 py-2 text-start">{ar ? 'الكود' : 'Code'}</th>
                <th className="px-4 py-2 text-start">{ar ? 'البلوك' : 'Block'}</th>
                <th className="px-4 py-2 text-start">{ar ? 'الشفافية' : 'Translucency'}</th>
                <th className="px-4 py-2 text-start">Scale</th>
                <th className="px-4 py-2 text-start">VITA</th>
                <th className="px-4 py-2 text-start">{ar ? 'التاريخ والساعة' : 'Date & time'}</th>
                <th className="px-4 py-2 text-start">{ar ? 'الحالة' : 'Status'}</th>
                <th className="px-4 py-2 text-start">{ar ? 'الحالات' : 'Cases'}</th>
                <th className="px-4 py-2 text-end" />
              </tr>
            </thead>
            <tbody>
              {blocks.map((b) => {
                const st = STATUS_META[b.status] ?? STATUS_META[BlockStatus.InStock]
                return (
                  <BlockRow
                    key={b.id}
                    block={b}
                    lang={lang}
                    statusLabel={ar ? st.ar : st.en}
                    statusStyle={{ backgroundColor: st.bg, color: st.fg }}
                    open={openBlockId === b.id}
                    onToggle={() => setOpenBlockId(openBlockId === b.id ? null : b.id)}
                    onLink={() => setLinkBlock(b)}
                    canManage={canManageBlocks}
                    onStatus={(status) => statusMutation.mutate({ id: b.id, status })}
                  />
                )
              })}
              {blocks.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                    {emptyText(blocksQuery.isLoading, ar, 'لا توجد بلوكات مسجلة بعد.', 'No blocks yet.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SpotlightCard>

      {linkBlock && (
        <LinkCaseModal
          lang={lang}
          block={linkBlock}
          onClose={() => setLinkBlock(null)}
          onLinked={(caseNumber) => {
            setLinkBlock(null)
            void queryClient.invalidateQueries({ queryKey: ['milling-blocks'] })
            void queryClient.invalidateQueries({ queryKey: ['block-cases'] })
            showToast(ar ? `تم ربط الحالة ${ltr(caseNumber)} بالبلوك ${ltr(linkBlock.code)}` : `Case ${caseNumber} linked to ${linkBlock.code}`)
          }}
        />
      )}
    </div>
  )
}

function BlockRow({
  block,
  lang,
  statusLabel,
  statusStyle,
  open,
  onToggle,
  onLink,
  canManage,
  onStatus,
}: {
  block: MillingBlockDto
  lang: Lang
  statusLabel: string
  statusStyle: React.CSSProperties
  open: boolean
  onToggle: () => void
  onLink: () => void
  canManage: boolean
  onStatus: (status: number) => void
}) {
  const ar = lang === 'ar'
  const casesQuery = useQuery({
    queryKey: ['block-cases', block.id],
    queryFn: () => authedJson<{ items: CaseBlockUsageDto[] }>(`/api/v1/milling/blocks/${block.id}/cases?pageSize=100`),
    enabled: open,
  })
  const translucency = TRANSLUCENCY_OPTIONS.find((o) => o.value === block.translucency)?.label ?? '-'

  return (
    <>
      <tr className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
        <td className="font-mono-code whitespace-nowrap px-4 py-2.5 font-bold" dir="ltr">{block.code}</td>
        <td className="px-4 py-2.5">
          <div className="font-semibold">{block.blockName}</div>
          {(block.supplierName || block.lotNumber) && (
            <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
              {[block.supplierName, block.lotNumber && `LOT ${block.lotNumber}`].filter(Boolean).join(' · ')}
            </div>
          )}
        </td>
        <td className="px-4 py-2.5">{translucency}</td>
        <td className="px-4 py-2.5" dir="ltr">{Number(block.scaleFactor).toFixed(SCALE_DECIMALS)}</td>
        <td className="px-4 py-2.5 font-bold">{block.vitaShade}</td>
        <td className="px-4 py-2.5">{fmtDateTime(block.createdAtUtc, lang)}</td>
        <td className="px-4 py-2.5">
          {canManage ? (
            <select value={block.status} onChange={(e) => onStatus(Number(e.target.value))} className="rounded-lg px-2 py-1 text-[11px] font-bold" style={statusStyle}>
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>{ar ? v.ar : v.en}</option>
              ))}
            </select>
          ) : (
            <span className="rounded-lg px-2 py-1 text-[11px] font-bold" style={statusStyle}>{statusLabel}</span>
          )}
        </td>
        <td className="px-4 py-2.5">
          <button type="button" onClick={onToggle} className="cursor-pointer font-bold underline" style={{ color: 'var(--brand-teal-ink)' }}>
            {block.casesCount}
          </button>
        </td>
        <td className="px-4 py-2.5 text-end">
          {block.status !== BlockStatus.Finished && (
            <button type="button" onClick={onLink} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold">
              <LinkSimple weight="bold" size={13} />
              {ar ? 'ربط حالة' : 'Link case'}
            </button>
          )}
        </td>
      </tr>
      {open && (
        <tr style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
          <td colSpan={9} className="px-6 py-3">
            {(casesQuery.data?.items ?? []).length === 0 ? (
              <span style={{ color: 'var(--ink-muted)' }}>{emptyText(casesQuery.isLoading, ar, 'مفيش حالات اتخرطت من البلوك ده.', 'No cases milled from this block.')}</span>
            ) : (
              <ul className="space-y-1">
                {casesQuery.data!.items.map((u) => (
                  <li key={u.id} className="flex flex-wrap gap-x-3">
                    <span className="font-mono-code font-bold" dir="ltr">{u.caseNumber}</span>
                    <span>{u.patientName}</span>
                    <span style={{ color: 'var(--ink-muted)' }}>{u.doctorName}</span>
                    {u.teethFdi && <span dir="ltr">#{u.teethFdi}</span>}
                    <span style={{ color: 'var(--ink-muted)' }}>{u.linkedByName} · {fmtDateTime(u.linkedAtUtc, lang)}</span>
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      )}
    </>
  )
}

function LinkCaseModal({
  lang,
  block,
  onClose,
  onLinked,
}: {
  lang: Lang
  block: MillingBlockDto
  onClose: () => void
  onLinked: (caseNumber: string) => void
}) {
  const ar = lang === 'ar'
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<CaseSummaryLite | null>(null)
  const [teeth, setTeeth] = useState('')
  const [error, setError] = useState<string | null>(null)

  const casesQuery = useQuery({
    queryKey: ['milling-case-search', q],
    queryFn: () => authedJson<{ items: CaseSummaryLite[] }>(`/api/v1/cases?pageSize=10&q=${encodeURIComponent(q)}`),
    enabled: q.trim().length >= MIN_SEARCH_CHARS,
  })

  const linkMutation = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/milling/blocks/${block.id}/cases`, {
        method: 'POST',
        body: JSON.stringify({ caseId: selected!.id, teethFdi: teeth || null }),
      }),
    onSuccess: () => onLinked(selected!.caseNumber),
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-lg space-y-3 rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-surface-1)', borderColor: 'var(--border-hairline)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">
            {ar ? 'ربط حالة بالبلوك' : 'Link case to block'} <span className="font-mono-code" dir="ltr">{block.code}</span>
          </h3>
          <button type="button" onClick={onClose} className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl">
            <X size={14} />
          </button>
        </div>
        <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSelected(null) }} placeholder={ar ? 'رقم الحالة أو اسم المريض…' : 'Case number or patient…'} className={fieldCls} style={fieldStyle} />
        <div className="max-h-56 space-y-1 overflow-y-auto">
          {(casesQuery.data?.items ?? []).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelected(c)}
              className="flex w-full cursor-pointer justify-between rounded-xl border px-3 py-2 text-start text-xs"
              style={{ borderColor: selected?.id === c.id ? 'var(--brand-teal)' : 'var(--border-hairline)', backgroundColor: selected?.id === c.id ? 'var(--bg-teal-tint)' : 'transparent' }}
            >
              <span className="font-mono-code font-bold" dir="ltr">{c.caseNumber}</span>
              <span>{c.patientName}</span>
              <span style={{ color: 'var(--ink-muted)' }}>{c.doctorNameAr}</span>
            </button>
          ))}
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold">{ar ? 'أرقام الأسنان (اختياري)' : 'Teeth FDI (optional)'}</label>
          <input value={teeth} onChange={(e) => setTeeth(e.target.value)} dir="ltr" placeholder="11,21" className={fieldCls} style={fieldStyle} />
        </div>
        {error && <p className="text-xs font-semibold" style={{ color: 'var(--semantic-danger, #c0392b)' }}>{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold">{ar ? 'إلغاء' : 'Cancel'}</button>
          <button type="button" disabled={!selected || linkMutation.isPending} onClick={() => linkMutation.mutate()} className="btn-coral cursor-pointer rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50">
            {ar ? 'ربط' : 'Link'}
          </button>
        </div>
      </div>
    </div>
  )
}
