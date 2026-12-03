import {
  ArrowCounterClockwise,
  Bell,
  BellRinging,
  CheckCircle,
  Checks,
  FileText,
  Headset,
  Receipt,
  WarningCircle,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { authedJson, type AppNotificationItem, type NotificationsFeed } from '../api/client'
import { fmtDate } from '../api/enums'
import type { Lang, NavKey } from '../i18n/translations'

interface NotificationBellProps {
  lang: Lang
  onSelectNotification: (item: AppNotificationItem) => void
}

function getCategoryIcon(cat: string) {
  switch (cat) {
    case 'Remake':
      return ArrowCounterClockwise
    case 'Billing':
      return Receipt
    case 'Support':
    case 'Grace':
      return Headset
    case 'Case':
      return FileText
    default:
      return BellRinging
  }
}

export function NotificationBell({ lang, onSelectNotification }: NotificationBellProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const feedQuery = useQuery({
    queryKey: ['notifications-feed'],
    queryFn: () => authedJson<NotificationsFeed>('/api/v1/notifications?take=30'),
    refetchInterval: 20_000,
  })

  const markReadMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications-feed'] }),
  })

  const markAllMutation = useMutation({
    mutationFn: () => authedJson('/api/v1/notifications/read-all', { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications-feed'] }),
  })

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  const unread = feedQuery.data?.unreadCount ?? 0
  const items = feedQuery.data?.items ?? []

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={lang === 'ar' ? 'الإشعارات' : 'Notifications'}
        title={lang === 'ar' ? 'مركز الإشعارات' : 'Notifications Center'}
        className="btn-surface relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl"
      >
        {unread > 0 ? (
          <BellRinging weight="duotone" size={18} style={{ color: 'var(--accent-coral)' }} />
        ) : (
          <Bell weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
        )}
        {unread > 0 && (
          <span
            className="font-num absolute -top-1 -end-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white shadow-sm"
            style={{ backgroundColor: 'var(--accent-coral)' }}
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="bento-card absolute end-0 top-11 z-50 w-[330px] max-w-[92vw] overflow-hidden p-0 shadow-2xl"
          >
            <div
              className="flex items-center justify-between border-b px-4 py-3"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
            >
              <div className="flex items-center gap-2">
                <BellRinging weight="duotone" size={17} style={{ color: 'var(--brand-teal-ink)' }} />
                <span className="font-display text-xs font-bold">
                  {lang === 'ar' ? `الإشعارات (${unread} غير مقروء)` : `Notifications (${unread} unread)`}
                </span>
              </div>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => markAllMutation.mutate()}
                  className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-bold hover:underline"
                  style={{ color: 'var(--brand-teal-ink)' }}
                >
                  <Checks size={13} />
                  {lang === 'ar' ? 'تحديد الكل كمقروء' : 'Mark all read'}
                </button>
              )}
            </div>

            <div className="max-h-[380px] divide-y overflow-y-auto" style={{ borderColor: 'var(--border-hairline)' }}>
              {items.length === 0 ? (
                <div className="py-10 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                  <CheckCircle weight="duotone" size={28} className="mx-auto mb-1.5 opacity-50" />
                  {lang === 'ar' ? 'لا توجد إشعارات جديدة — كل شيء محدّث!' : 'You are all caught up!'}
                </div>
              ) : (
                items.map((n) => {
                  const Icon = getCategoryIcon(n.category)
                  const isUrgent = n.severity === 'Urgent' || n.severity === 'Warning'
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.isRead) markReadMutation.mutate(n.id)
                        setOpen(false)
                        onSelectNotification(n)
                      }}
                      className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-3 text-start text-xs transition hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: !n.isRead ? (isUrgent ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)') : undefined,
                      }}
                    >
                      <span
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                        style={{
                          backgroundColor: isUrgent ? 'var(--accent-coral)' : 'var(--brand-teal-solid)',
                          color: '#FFFFFF',
                        }}
                      >
                        {isUrgent && n.category === 'Grace' ? <WarningCircle size={16} /> : <Icon weight="duotone" size={16} />}
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-start justify-between gap-1.5">
                          <p className={`text-[11px] leading-snug ${!n.isRead ? 'font-bold' : 'font-semibold'}`}>
                            {n.titleAr}
                          </p>
                          {!n.isRead && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: 'var(--accent-coral)' }} />
                          )}
                        </div>
                        <p className="line-clamp-2 text-[10px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                          {n.bodyAr}
                        </p>
                        <p className="font-num text-[9px]" style={{ color: 'var(--ink-muted)' }}>
                          {fmtDate(n.createdAtUtc)}
                        </p>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function isValidNavKey(route: string): route is NavKey {
  return [
    'dashboard',
    'new-case',
    'cases',
    'production',
    'dispatch',
    'doctors',
    'invoices',
    'inventory',
    'accounting',
    'commissions',
    'lab-billing',
    'lab-support',
    'lab-profile',
    'ceo-dashboard',
    'platform-finance',
    'platform-receipts',
    'admin-tenants',
    'platform-tickets',
    'platform-grace',
    'platform-promos',
    'platform-broadcasts',
    'platform-staff',
    'platform-audit',
    'platform-health',
  ].includes(route)
}
