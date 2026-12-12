import {
  CheckCircle,
  Headset,
  MagnifyingGlass,
  Paperclip,
  PaperPlaneTilt,
  Plus,
  UploadSimple,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  authedJson,
  fetchAuthedBlobUrl,
  type SupportTicketDetail,
  type SupportTicketSummary,
} from '../api/client'
import { fmtDate } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { useAuth } from '../context/AuthContext'
import { useDebounce } from '../hooks/useDebounce'
import type { Lang } from '../i18n/translations'

interface SupportTicketsViewProps {
  lang: Lang
  mode: 'platform' | 'lab'
  initialSubject?: string
  initialCategory?: string
}

const STATUS_META: Record<number, { ar: string; en: string; bg: string; fg: string }> = {
  0: { ar: 'مفتوحة', en: 'Open', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  1: { ar: 'قيد المعالجة', en: 'In Progress', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  2: { ar: 'تم الحل', en: 'Resolved', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  3: { ar: 'مغلقة', en: 'Closed', bg: 'var(--bg-surface-2)', fg: 'var(--ink-muted)' },
}

const PRIORITY_META: Record<number, { ar: string; en: string; color: string }> = {
  0: { ar: 'عادي', en: 'Normal', color: 'var(--ink-muted)' },
  1: { ar: 'مهم', en: 'High', color: 'var(--semantic-warning)' },
  2: { ar: 'عاجل', en: 'Urgent', color: 'var(--accent-coral)' },
}

export function SupportTicketsView({ lang, mode, initialSubject = '', initialCategory = 'Technical' }: SupportTicketsViewProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 280)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [replyStatus, setReplyStatus] = useState<number | ''>('')
  const [previewImg, setPreviewImg] = useState<{ url: string; name: string } | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // New ticket form (Lab mode)
  const [showNewForm, setShowNewForm] = useState(Boolean(initialSubject))
  const [labNameOverride, setLabNameOverride] = useState(user?.labNameAr ?? '')
  const [subject, setSubject] = useState(initialSubject)
  const [category, setCategory] = useState(initialCategory)
  const [priority, setPriority] = useState(1)
  const [description, setDescription] = useState('')
  const [attachment, setAttachment] = useState<File | null>(null)

  const basePath = mode === 'platform' ? '/api/v1/platform/tickets' : '/api/v1/lab/support-tickets'

  const ticketsQuery = useQuery({
    queryKey: ['support-tickets', mode, statusFilter, debouncedSearch],
    queryFn: () => {
      if (mode === 'platform') {
        const qs = new URLSearchParams()
        if (statusFilter) qs.set('status', statusFilter)
        if (debouncedSearch.trim()) qs.set('search', debouncedSearch.trim())
        return authedJson<SupportTicketSummary[]>(`${basePath}${qs.toString() ? `?${qs}` : ''}`)
      }
      return authedJson<SupportTicketSummary[]>(basePath)
    },
  })

  const detailQuery = useQuery({
    queryKey: ['support-ticket-detail', mode, selectedId],
    queryFn: () => authedJson<SupportTicketDetail>(`${basePath}/${selectedId}`),
    enabled: Boolean(selectedId),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['support-tickets'] })
    void queryClient.invalidateQueries({ queryKey: ['support-ticket-detail'] })
    void queryClient.invalidateQueries({ queryKey: ['notifications-feed'] })
  }

  const createTicketMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('subject', subject.trim())
      fd.append('description', description.trim())
      fd.append('category', category)
      fd.append('priority', String(priority))
      if (labNameOverride.trim()) fd.append('labNameOverride', labNameOverride.trim())
      if (attachment) fd.append('attachment', attachment)
      return authedJson<SupportTicketDetail>('/api/v1/lab/support-tickets', { method: 'POST', body: fd })
    },
    onSuccess: (created) => {
      setSubject('')
      setDescription('')
      setAttachment(null)
      setShowNewForm(false)
      setSelectedId(created.id)
      invalidate()
      setToast(
        lang === 'ar'
          ? `تم إرسال طلب الدعم الفني بنجاح (${created.ticketNumber}) — سيتابع معك فريقنا فوراً.`
          : `Ticket ${created.ticketNumber} submitted to support!`,
      )
      setTimeout(() => setToast(null), 4500)
    },
  })

  const replyMutation = useMutation({
    mutationFn: () =>
      authedJson<SupportTicketDetail>(`${basePath}/${selectedId}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          message: replyText.trim(),
          newStatus: mode === 'platform' && replyStatus !== '' ? Number(replyStatus) : null,
        }),
      }),
    onSuccess: () => {
      setReplyText('')
      setReplyStatus('')
      invalidate()
    },
  })

  const statusMutation = useMutation({
    mutationFn: (st: number) =>
      authedJson<SupportTicketDetail>(`/api/v1/platform/tickets/${selectedId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: st }),
      }),
    onSuccess: () => invalidate(),
  })

  const openAttachment = async (t: SupportTicketDetail) => {
    const url = await fetchAuthedBlobUrl(`${basePath}/${t.id}/attachment`)
    if (url) setPreviewImg({ url, name: t.attachmentFileName || 'attachment.png' })
  }

  const tickets = ticketsQuery.data ?? []
  const activeTicket = detailQuery.data
  const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none transition focus:border-[var(--brand-teal)]'

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          <CheckCircle weight="fill" size={15} className="inline me-1.5" />
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Headset weight="duotone" size={24} style={{ color: 'var(--brand-teal-ink)' }} />
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold">
              {mode === 'platform'
                ? lang === 'ar' ? 'تذاكر وطلبات الدعم الفني الواردة من المعامل' : 'Incoming Laboratory Support Desk'
                : lang === 'ar' ? 'خدمة الدعم الفني وتقديم الشكاوى والطلبات' : 'Technical Support & Requests'}
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {mode === 'platform'
                ? lang === 'ar' ? 'استقبل مشكلات وطلبات المعامل، راجع المرفقات، ورد عليها مباشرة مع تنبيه فوري للمعمل' : 'Receive lab support issues, view attachments, and reply directly'
                : lang === 'ar' ? 'عندك مشكلة في السيستم، استفسار عن اشتراك، أو طلب تعديل؟ ابعت تذكرة وهيرد عليك الدعم الفني فوراً' : 'Submit a technical, billing, or workflow support ticket directly to our team'}
            </p>
          </div>
        </div>

        {mode === 'lab' ? (
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold"
          >
            <Plus weight="bold" size={15} />
            {lang === 'ar' ? 'فتح تذكرة دعم جديدة' : 'New Support Ticket'}
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {(['', 'Open', 'InProgress', 'Resolved', 'Closed'] as const).map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setStatusFilter(st)}
                className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition"
                style={{
                  background: statusFilter === st ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
                  color: statusFilter === st ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                }}
              >
                {st === '' ? (lang === 'ar' ? 'الكل' : 'All') : st === 'Open' ? (lang === 'ar' ? 'مفتوحة' : 'Open') : st === 'InProgress' ? (lang === 'ar' ? 'قيد المعالجة' : 'In Progress') : st === 'Resolved' ? (lang === 'ar' ? 'تم الحل' : 'Resolved') : lang === 'ar' ? 'مغلقة' : 'Closed'}
              </button>
            ))}
            <div className="flex items-center gap-1.5 rounded-xl border px-3 py-1.5" style={{ backgroundColor: 'var(--bg-surface-1)', borderColor: 'var(--border-hairline)' }}>
              <MagnifyingGlass size={14} style={{ color: 'var(--ink-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'بحث بالمعمل أو التذكرة...' : 'Search ticket or lab...'}
                className="bg-transparent text-xs outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Lab New Ticket Form */}
      {mode === 'lab' && showNewForm && (
        <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">{lang === 'ar' ? 'إرسال طلب أو مشكلة للدعم الفني' : 'Submit Support Request'}</h3>
            <button type="button" onClick={() => setShowNewForm(false)} className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg">
              <X size={14} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'اسم المعمل' : 'Laboratory Name'}</label>
              <input value={labNameOverride} onChange={(e) => setLabNameOverride(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'نوع الطلب' : 'Category'}</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <option value="Technical">{lang === 'ar' ? 'مشكلة تقنية في السيستم' : 'Technical Issue'}</option>
                <option value="Billing">{lang === 'ar' ? 'الاشتراك أو عملية الدفع' : 'Billing / Payment'}</option>
                <option value="Operation">{lang === 'ar' ? 'مساعدة في الشغل والتشغيل' : 'Workflow Help'}</option>
                <option value="Feature">{lang === 'ar' ? 'اقتراح أو ميزة جديدة' : 'Feature Request'}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الأولوية' : 'Priority'}</label>
              <select value={priority} onChange={(e) => setPriority(Number(e.target.value))} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <option value={0}>{lang === 'ar' ? 'عادي' : 'Normal'}</option>
                <option value={1}>{lang === 'ar' ? 'مهم' : 'High'}</option>
                <option value={2}>{lang === 'ar' ? 'عاجل جداً' : 'Urgent'}</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'عنوان المشكلة أو الطلب *' : 'Subject *'}</label>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={lang === 'ar' ? 'مثال: مشكلة في تأكيد إيصال التحويل أو طباعة التذكرة' : 'Brief summary...'} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'شرح المشكلة بالتفصيل *' : 'Description *'}</label>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={lang === 'ar' ? 'اكتب تفاصيل المشكلة أو الطلب ليقوم فريق الدعم الفني بحلها سريعاً...' : 'Describe your issue...'} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-strong)' }}>
                <UploadSimple size={15} style={{ color: 'var(--brand-teal-ink)' }} />
                <span className="truncate">{attachment ? attachment.name : lang === 'ar' ? 'إرفاق صورة شاشة أو ملف (اختياري — حتى 50MB)' : 'Attach screenshot/file (optional)'}</span>
                <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" className="hidden" onChange={(e) => setAttachment(e.target.files?.[0] ?? null)} />
              </label>
            </div>
            <button
              type="button"
              disabled={!subject.trim() || !description.trim() || createTicketMutation.isPending}
              onClick={() => createTicketMutation.mutate()}
              className="btn-coral inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold disabled:opacity-50"
            >
              <PaperPlaneTilt weight="bold" size={15} />
              {lang === 'ar' ? 'إرسال للدعم الفني' : 'Submit Ticket'}
            </button>
          </div>
        </SpotlightCard>
      )}

      {/* Split Layout: Ticket List + Thread Detail */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SpotlightCard interactive={false} className="p-3 sm:p-4 lg:col-span-5 space-y-2 max-h-[640px] overflow-y-auto">
          {tickets.length === 0 ? (
            <p className="py-12 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar' ? 'لا توجد تذاكر دعم فني حالياً.' : 'No support tickets yet.'}
            </p>
          ) : (
            tickets.map((t) => {
              const sm = STATUS_META[t.status] ?? STATUS_META[0]
              const pm = PRIORITY_META[t.priority] ?? PRIORITY_META[0]
              const active = selectedId === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className="w-full cursor-pointer rounded-2xl border p-3 text-start text-xs transition"
                  style={{
                    backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                    borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span dir="ltr" className="font-mono-code text-[10px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                      {t.ticketNumber}
                    </span>
                    <span className="rounded-full px-2 py-0.5 text-[9px] font-bold" style={{ backgroundColor: sm.bg, color: sm.fg }}>
                      {lang === 'ar' ? sm.ar : sm.en}
                    </span>
                  </div>
                  <p className="mt-1 font-bold">{t.subject}</p>
                  <p className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {mode === 'platform' ? `${t.labNameAr} · ${t.createdByName}` : t.category} ·{' '}
                    <span style={{ color: pm.color, fontWeight: 700 }}>{lang === 'ar' ? pm.ar : pm.en}</span> · {fmtDate(t.updatedAtUtc)}
                  </p>
                </button>
              )
            })
          )}
        </SpotlightCard>

        <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-7 flex flex-col justify-between min-h-[420px]">
          {!selectedId || !activeTicket ? (
            <div className="m-auto text-center text-xs space-y-2 py-12" style={{ color: 'var(--ink-muted)' }}>
              <Headset weight="duotone" size={36} className="mx-auto opacity-50" />
              <p>{lang === 'ar' ? 'اختر أي تذكرة من القائمة لعرض التفاصيل والمحادثة مع الدعم الفني.' : 'Select a ticket to inspect conversation & reply.'}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <div>
                  <span dir="ltr" className="font-mono-code text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    {activeTicket.ticketNumber}
                  </span>
                  <h3 className="font-display text-base font-bold">{activeTicket.subject}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {activeTicket.labNameAr} · {activeTicket.createdByName} (<span dir="ltr">{activeTicket.createdByPhone}</span>) · {fmtDate(activeTicket.createdAtUtc)}
                  </p>
                </div>

                {mode === 'platform' && (
                  <select
                    value={activeTicket.status}
                    onChange={(e) => statusMutation.mutate(Number(e.target.value))}
                    className="rounded-xl border px-3 py-1.5 text-xs font-bold outline-none"
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value={0}>{lang === 'ar' ? 'مفتوحة' : 'Open'}</option>
                    <option value={1}>{lang === 'ar' ? 'قيد المعالجة' : 'In Progress'}</option>
                    <option value={2}>{lang === 'ar' ? 'تم الحل' : 'Resolved'}</option>
                    <option value={3}>{lang === 'ar' ? 'مغلقة' : 'Closed'}</option>
                  </select>
                )}
              </div>

              <div className="rounded-2xl border p-3.5 text-xs leading-relaxed space-y-2" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <p>{activeTicket.description}</p>
                {activeTicket.hasAttachment && (
                  <button
                    type="button"
                    onClick={() => void openAttachment(activeTicket)}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                    style={{ color: 'var(--brand-teal-ink)' }}
                  >
                    <Paperclip size={14} />
                    {activeTicket.attachmentFileName || (lang === 'ar' ? 'عرض المرفق' : 'View Attachment')}
                  </button>
                )}
              </div>

              {/* Conversation Thread */}
              <div className="space-y-2 max-h-[260px] overflow-y-auto pe-1">
                {activeTicket.replies.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-2xl border p-3 text-xs ${r.isFromPlatform ? 'ms-6' : 'me-6'}`}
                    style={{
                      backgroundColor: r.isFromPlatform ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                      borderColor: r.isFromPlatform ? 'var(--brand-teal)' : 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                      <span>{r.authorName} {r.isFromPlatform ? (lang === 'ar' ? '(الدعم الفني للمنصة)' : '(Platform Support)') : ''}</span>
                      <span className="font-num opacity-70">{fmtDate(r.createdAtUtc)}</span>
                    </div>
                    <p>{r.message}</p>
                  </div>
                ))}
              </div>

              {/* Reply Box */}
              <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={lang === 'ar' ? 'اكتب ردك هنا...' : 'Write your reply...'}
                  className={inputCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {mode === 'platform' ? (
                    <select
                      value={replyStatus}
                      onChange={(e) => setReplyStatus(e.target.value === '' ? '' : Number(e.target.value))}
                      className="rounded-xl border px-3 py-1.5 text-xs font-semibold outline-none"
                      style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                    >
                      <option value="">{lang === 'ar' ? 'تغيير الحالة مع الرد (قيد المعالجة)' : 'Auto: In Progress'}</option>
                      <option value={2}>{lang === 'ar' ? 'تحديد كـ تم الحل مع الرد' : 'Mark Resolved'}</option>
                      <option value={3}>{lang === 'ar' ? 'إغلاق التذكرة مع الرد' : 'Close Ticket'}</option>
                    </select>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    disabled={!replyText.trim() || replyMutation.isPending}
                    onClick={() => replyMutation.mutate()}
                    className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    <PaperPlaneTilt weight="bold" size={14} />
                    {lang === 'ar' ? 'إرسال الرد' : 'Send Reply'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </SpotlightCard>
      </div>

      {previewImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => {
            URL.revokeObjectURL(previewImg.url)
            setPreviewImg(null)
          }}
        >
          <div className="bento-card w-full max-w-2xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold">{previewImg.name}</p>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewImg.url)
                  setPreviewImg(null)
                }}
                className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
              >
                <X size={15} />
              </button>
            </div>
            <img src={previewImg.url} alt={previewImg.name} loading="lazy" decoding="async" className="max-h-[72vh] w-full rounded-xl object-contain" />
          </div>
        </div>
      )}
    </div>
  )
}
