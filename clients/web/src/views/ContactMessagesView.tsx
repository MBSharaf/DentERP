import { CheckCircle, EnvelopeSimple, EnvelopeSimpleOpen, Phone } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { fmtDate } from '../api/enums'
import type { components } from '../api/schema'
import type { Lang } from '../i18n/translations'

type ContactMessage = components['schemas']['ContactMessageDto']
type ContactMessagePage = components['schemas']['PagedResultOfContactMessageDto']

const PAGE_SIZE = 20
const QUERY_KEY = 'platform-contact-messages'
const READ_STYLE = { opacity: 0.75 }

/** Platform team inbox for messages sent from the public "Contact us" page. */
export function ContactMessagesView({ lang }: { lang: Lang }) {
  const isAr = lang === 'ar'
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [unreadOnly, setUnreadOnly] = useState(false)

  const messagesQuery = useQuery({
    queryKey: [QUERY_KEY, page, unreadOnly],
    queryFn: () =>
      authedJson<ContactMessagePage>(
        `/api/v1/platform/contact-messages?page=${page}&pageSize=${PAGE_SIZE}&unreadOnly=${unreadOnly}`,
      ),
  })

  const markRead = useMutation({
    mutationFn: (id: string) => authedJson<void>(`/api/v1/platform/contact-messages/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })

  const data = messagesQuery.data
  const items: ContactMessage[] = data?.items ?? []
  const totalPages = Number(data?.totalPages ?? 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{isAr ? 'رسائل التواصل' : 'Contact Messages'}</h1>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {isAr ? 'الرسائل الواردة من صفحة "تواصل معنا" العامة.' : 'Messages sent from the public "Contact us" page.'}
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => {
              setUnreadOnly(e.target.checked)
              setPage(1)
            }}
            className="h-4 w-4 accent-[#76ABAE]"
          />
          {isAr ? 'غير المقروءة فقط' : 'Unread only'}
        </label>
      </div>

      {messagesQuery.isLoading && <p className="text-sm">{isAr ? 'جاري التحميل...' : 'Loading...'}</p>}
      {messagesQuery.isError && (
        <p className="text-sm font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
          {(messagesQuery.error as Error).message}
        </p>
      )}
      {!messagesQuery.isLoading && items.length === 0 && (
        <div className="bento-card p-8 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
          {isAr ? 'لا توجد رسائل.' : 'No messages.'}
        </div>
      )}

      <ul className="space-y-3">
        {items.map((m) => (
          <li key={m.id} className="bento-card space-y-2 p-4" style={m.isRead ? READ_STYLE : undefined}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {m.isRead ? (
                  <EnvelopeSimpleOpen size={18} weight="duotone" style={{ color: 'var(--ink-muted)' }} />
                ) : (
                  <EnvelopeSimple size={18} weight="fill" style={{ color: 'var(--brand-teal-ink)' }} />
                )}
                <div>
                  <p className="text-sm font-extrabold">
                    {m.fullName}
                    {m.labName && (
                      <span className="ms-2 text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                        · {m.labName}
                      </span>
                    )}
                  </p>
                  {m.subject && <p className="text-xs font-bold">{m.subject}</p>}
                </div>
              </div>
              <span className="font-num text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {fmtDate(m.createdAtUtc)}
              </span>
            </div>

            <p className="whitespace-pre-wrap text-sm leading-7" style={{ color: 'var(--ink-secondary)' }}>
              {m.message}
            </p>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {m.email && (
                <a href={`mailto:${m.email}`} className="flex items-center gap-1 font-bold hover:underline" dir="ltr">
                  <EnvelopeSimple size={13} /> {m.email}
                </a>
              )}
              {m.phone && (
                <a href={`tel:${m.phone}`} className="flex items-center gap-1 font-bold hover:underline" dir="ltr">
                  <Phone size={13} /> {m.phone}
                </a>
              )}
              {!m.isRead && (
                <button
                  type="button"
                  onClick={() => markRead.mutate(m.id)}
                  disabled={markRead.isPending}
                  className="btn-surface ms-auto flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 font-bold disabled:opacity-60"
                >
                  <CheckCircle size={14} weight="bold" />
                  {isAr ? 'تمت القراءة' : 'Mark as read'}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-xs font-bold">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 disabled:opacity-50"
          >
            {isAr ? 'السابق' : 'Previous'}
          </button>
          <span className="font-num">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 disabled:opacity-50"
          >
            {isAr ? 'التالي' : 'Next'}
          </button>
        </div>
      )}
    </div>
  )
}
