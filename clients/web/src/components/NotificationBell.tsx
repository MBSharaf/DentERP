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
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { authedJson, type AppNotificationItem, type NotificationsFeed } from '../api/client'
import { fmtDate, pickLang } from '../api/enums'
import type { Lang, NavKey } from '../i18n/translations'

interface NotificationBellProps {
  lang: Lang
  onSelectNotification: (item: AppNotificationItem) => void
  onViewAll?: () => void
}

function getCategoryIcon(cat: string) {
  switch (cat) {
    case 'Remake':
      return ArrowCounterClockwise
    case 'Billing':
    case 'Payment':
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

export function NotificationBell({ lang, onSelectNotification, onViewAll }: NotificationBellProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number }>({
    top: 64,
    left: 12,
    width: 340,
  })

  const feedQuery = useQuery({
    queryKey: ['notifications-feed'],
    queryFn: () => authedJson<NotificationsFeed>('/api/v1/notifications?take=30'),
    refetchInterval: 20_000,
  })

  const markReadMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/notifications/${id}/read`, { method: 'PATCH', keepalive: true }),
    // Optimistic UI: decrement badge & mark item read at 0ms, rollback on network failure
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['notifications-feed'] })
      const prev = queryClient.getQueryData<NotificationsFeed>(['notifications-feed'])
      if (prev) {
        const target = prev.items.find((n) => n.id === id)
        if (target && !target.isRead) {
          queryClient.setQueryData<NotificationsFeed>(['notifications-feed'], {
            ...prev,
            unreadCount: Math.max(0, prev.unreadCount - 1),
            items: prev.items.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
          })
        }
      }
      return { prev }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['notifications-feed'], ctx.prev)
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['notifications-feed'] }),
  })

  const markAllMutation = useMutation({
    mutationFn: () => authedJson('/api/v1/notifications/read-all', { method: 'POST' }),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications-feed'] })
      const prev = queryClient.getQueryData<NotificationsFeed>(['notifications-feed'])
      if (prev) {
        queryClient.setQueryData<NotificationsFeed>(['notifications-feed'], {
          ...prev,
          unreadCount: 0,
          items: prev.items.map((n) => ({ ...n, isRead: true })),
        })
      }
      return { prev }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['notifications-feed'], ctx.prev)
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['notifications-feed'] }),
  })

  const computePanelPos = useCallback(() => {
    const btn = buttonRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const vw = window.innerWidth
    const width = Math.min(348, vw - 24)
    const isRtl = document.documentElement.dir === 'rtl'
    // Anchor flush with the bell's logical end edge, clamped strictly inside viewport bounds
    const desiredLeft = isRtl ? rect.left : rect.right - width
    const clampedLeft = Math.max(12, Math.min(desiredLeft, vw - width - 12))
    const top = Math.min(rect.bottom + 8, window.innerHeight - 160)
    setPanelPos({ top, left: clampedLeft, width })
  }, [])

  useEffect(() => {
    if (!open) return
    computePanelPos()

    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('resize', computePanelPos)
    window.addEventListener('scroll', computePanelPos, true)
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('resize', computePanelPos)
      window.removeEventListener('scroll', computePanelPos, true)
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, computePanelPos])

  const unread = feedQuery.data?.unreadCount ?? 0
  const items = feedQuery.data?.items ?? []

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={lang === 'ar' ? 'الإشعارات' : 'Notifications'}
        aria-expanded={open}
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

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={panelRef}
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.16 }}
                style={{
                  position: 'fixed',
                  top: panelPos.top,
                  left: panelPos.left,
                  width: panelPos.width,
                  zIndex: 9999,
                  backgroundColor: 'var(--bg-surface-solid)',
                  borderColor: 'var(--border-strong)',
                  boxShadow: 'var(--shadow-float)',
                }}
                className="overflow-hidden rounded-2xl border"
              >
                <div
                  className="flex items-center justify-between border-b px-4 py-3"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
                >
                  <div className="flex items-center gap-2">
                    <BellRinging weight="duotone" size={17} style={{ color: 'var(--brand-teal-ink)' }} />
                    <span className="font-display text-xs font-bold">
                      {pickLang(lang, `الإشعارات (${unread} غير مقروء)`, `Notifications (${unread} unread)`, `Notifications (${unread} non lues)`)}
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
                      {pickLang(lang, 'تحديد الكل كمقروء', 'Mark all read', 'Tout marquer lu')}
                    </button>
                  )}
                </div>

                <div className="max-h-[380px] divide-y overflow-y-auto" style={{ borderColor: 'var(--border-hairline)' }}>
                  {items.length === 0 ? (
                    <div className="py-10 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                      <CheckCircle weight="duotone" size={28} className="mx-auto mb-1.5 opacity-50" />
                      {pickLang(lang, 'لا توجد إشعارات جديدة — كل شيء محدّث!', 'You are all caught up!', 'Tout est à jour !')}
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
                            backgroundColor: !n.isRead
                              ? isUrgent
                                ? 'var(--bg-coral-tint)'
                                : 'var(--bg-teal-tint)'
                              : undefined,
                          }}
                        >
                          <span
                            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                            style={{
                              backgroundColor: isUrgent ? 'var(--accent-coral)' : 'var(--brand-teal-solid)',
                              color: '#FFFFFF',
                            }}
                          >
                            {isUrgent && n.category === 'Grace' ? (
                              <WarningCircle size={16} />
                            ) : (
                              <Icon weight="duotone" size={16} />
                            )}
                          </span>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-start justify-between gap-1.5">
                              <p className={`text-[11px] leading-snug ${!n.isRead ? 'font-bold' : 'font-semibold'}`}>
                                {pickLang(lang, n.titleAr, n.titleEn ?? n.titleAr, n.titleFr ?? n.titleEn ?? n.titleAr)}
                              </p>
                              {!n.isRead && (
                                <span
                                  className="mt-1 h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: 'var(--accent-coral)' }}
                                />
                              )}
                            </div>
                            <p className="line-clamp-2 text-[10px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                              {pickLang(lang, n.bodyAr, n.bodyEn ?? n.bodyAr, n.bodyFr ?? n.bodyEn ?? n.bodyAr)}
                            </p>
                            <p className="font-num text-[9px]" style={{ color: 'var(--ink-muted)' }}>
                              {fmtDate(n.createdAtUtc, lang)}
                            </p>
                          </div>
                        </button>
                      )
                    })
                  )}
                </div>
                {onViewAll && (
                  <div className="border-t p-2 text-center" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        onViewAll()
                      }}
                      className="w-full cursor-pointer rounded-xl py-1.5 text-xs font-bold hover:underline"
                      style={{ color: 'var(--brand-teal-ink)' }}
                    >
                      {pickLang(lang, 'عرض مركز الإشعارات بالكامل ←', 'View All in Notification Center →', 'Voir tout dans le centre →')}
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  )
}

export function isValidNavKey(route: string): route is NavKey {
  return [
    'dashboard',
    'new-case',
    'cases',
    'production',
    'departments',
    'dept-dashboard',
    'outsourcing',
    'remakes',
    'notifications',
    'data-transfer',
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
    'admin-tenants',
    'platform-tickets',
    'platform-messages',
    'platform-grace',
    'lab-approvals',
    'platform-promos',
    'platform-broadcasts',
    'platform-staff',
    'platform-audit',
    'platform-health',
  ].includes(route)
}
