import { Alarm, BellRinging, CheckCircle, Checks, Play, Sliders } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedJson, type AppNotificationItem, type NotificationsFeed } from '../api/client'
import { fmtDate, pickLang } from '../api/enums'
import { ListRowsSkeleton } from '../components/Skeleton'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

interface NotificationPreferencesDto {
  enabledCategories: string[]
  inAppEnabled: boolean
  browserPushEnabled: boolean
  emailEnabled: boolean
  whatsAppEnabled: boolean
}

interface SmartReminderRuleDto {
  designApprovalFirstHours: number
  designApprovalSecondHours: number
  caseOverdueReminderHours: number
  supplierOverdueReminderHours: number
  lowStockReminderHours: number
  receivablesOverdueDays: number
  isEnabled: boolean
}

interface SmartReminderRunSummaryDto {
  designRemindersSent: number
  caseOverdueRemindersSent: number
  supplierOverdueRemindersSent: number
  lowStockRemindersSent: number
  receivablesRemindersSent: number
}

const CATEGORIES: { key: string; ar: string; en: string; fr: string }[] = [
  { key: 'All', ar: 'الكل', en: 'All', fr: 'Tout' },
  { key: 'Production', ar: 'الإنتاج', en: 'Production', fr: 'Production' },
  { key: 'Cases', ar: 'الحالات', en: 'Cases', fr: 'Cas' },
  { key: 'DesignApproval', ar: 'اعتماد التصميم', en: 'Design Approval', fr: 'Conception' },
  { key: 'Doctors', ar: 'الأطباء', en: 'Doctors', fr: 'Dentistes' },
  { key: 'Remakes', ar: 'إعادة التصنيع', en: 'Remakes', fr: 'Reprises' },
  { key: 'Suppliers', ar: 'الموردون والخارجي', en: 'Suppliers', fr: 'Fournisseurs' },
  { key: 'Inventory', ar: 'المخزن', en: 'Inventory', fr: 'Inventaire' },
  { key: 'Financial', ar: 'المالية', en: 'Financial', fr: 'Finances' },
  { key: 'System', ar: 'النظام', en: 'System', fr: 'Système' },
]

const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none'
const inputStyle = { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }

export function NotificationsView({
  lang,
  canManageReminders,
  onSelectNotification,
}: {
  lang: Lang
  canManageReminders: boolean
  onSelectNotification: (item: AppNotificationItem) => void
}) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'inbox' | 'preferences' | 'reminders'>('inbox')
  const [category, setCategory] = useState('All')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const [prefs, setPrefs] = useState<NotificationPreferencesDto>({
    enabledCategories: CATEGORIES.filter((c) => c.key !== 'All').map((c) => c.key),
    inAppEnabled: true,
    browserPushEnabled: false,
    emailEnabled: false,
    whatsAppEnabled: false,
  })

  const [rules, setRules] = useState<SmartReminderRuleDto>({
    designApprovalFirstHours: 24,
    designApprovalSecondHours: 48,
    caseOverdueReminderHours: 24,
    supplierOverdueReminderHours: 24,
    lowStockReminderHours: 24,
    receivablesOverdueDays: 30,
    isEnabled: true,
  })

  const feedQuery = useQuery({
    queryKey: ['notifications-center', category, unreadOnly],
    queryFn: () => {
      const qs = new URLSearchParams({ take: '80', unreadOnly: String(unreadOnly) })
      if (category !== 'All') qs.set('category', category)
      return authedJson<NotificationsFeed>(`/api/v1/notifications?${qs.toString()}`)
    },
  })

  const prefsQuery = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: () => authedJson<NotificationPreferencesDto>('/api/v1/notifications/preferences'),
    enabled: tab === 'preferences',
  })

  const rulesQuery = useQuery({
    queryKey: ['smart-reminder-rules'],
    queryFn: () => authedJson<SmartReminderRuleDto>('/api/v1/notifications/reminder-rules'),
    enabled: canManageReminders && tab === 'reminders',
  })

  useEffect(() => { if (prefsQuery.data) setPrefs(prefsQuery.data) }, [prefsQuery.data])
  useEffect(() => { if (rulesQuery.data) setRules(rulesQuery.data) }, [rulesQuery.data])

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 3500) }

  const markReadMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/notifications/${id}/read`, { method: 'PATCH', keepalive: true }),
    // Optimistic UI: instantly mark read in both Notification Center & Header Bell before server responds
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['notifications-center'] })
      await queryClient.cancelQueries({ queryKey: ['notifications-feed'] })
      const centerKey = ['notifications-center', category, unreadOnly]
      const prevCenter = queryClient.getQueryData<NotificationsFeed>(centerKey)
      const prevBell = queryClient.getQueryData<NotificationsFeed>(['notifications-feed'])
      const patchFeed = (feed: NotificationsFeed | undefined): NotificationsFeed | undefined => {
        if (!feed) return feed
        const target = feed.items.find((n) => n.id === id)
        if (!target || target.isRead) return feed
        return {
          ...feed,
          unreadCount: Math.max(0, feed.unreadCount - 1),
          items: feed.items.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
        }
      }
      queryClient.setQueryData<NotificationsFeed>(centerKey, patchFeed)
      queryClient.setQueryData<NotificationsFeed>(['notifications-feed'], patchFeed)
      return { prevCenter, prevBell, centerKey }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prevCenter) queryClient.setQueryData(ctx.centerKey, ctx.prevCenter)
      if (ctx?.prevBell) queryClient.setQueryData(['notifications-feed'], ctx.prevBell)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications-center'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications-feed'] })
    },
  })

  const markAllMutation = useMutation({
    mutationFn: () => authedJson(`/api/v1/notifications/read-all${category !== 'All' ? `?category=${category}` : ''}`, { method: 'POST' }),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications-center'] })
      await queryClient.cancelQueries({ queryKey: ['notifications-feed'] })
      const centerKey = ['notifications-center', category, unreadOnly]
      const prevCenter = queryClient.getQueryData<NotificationsFeed>(centerKey)
      const prevBell = queryClient.getQueryData<NotificationsFeed>(['notifications-feed'])
      queryClient.setQueryData<NotificationsFeed>(centerKey, (feed) =>
        feed ? { ...feed, unreadCount: category === 'All' ? 0 : feed.unreadCount, items: feed.items.map((n) => ({ ...n, isRead: true })) } : feed,
      )
      if (category === 'All') {
        queryClient.setQueryData<NotificationsFeed>(['notifications-feed'], (feed) =>
          feed ? { ...feed, unreadCount: 0, items: feed.items.map((n) => ({ ...n, isRead: true })) } : feed,
        )
      }
      return { prevCenter, prevBell, centerKey }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prevCenter) queryClient.setQueryData(ctx.centerKey, ctx.prevCenter)
      if (ctx?.prevBell) queryClient.setQueryData(['notifications-feed'], ctx.prevBell)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications-center'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications-feed'] })
    },
  })

  const savePrefsMutation = useMutation({
    mutationFn: () => authedJson('/api/v1/notifications/preferences', { method: 'PUT', body: JSON.stringify(prefs) }),
    onSuccess: () => {
      showToast(pickLang(lang, 'تم حفظ إعدادات الإشعارات.', 'Notification preferences saved.', 'Préférences enregistrées.'))
      void queryClient.invalidateQueries({ queryKey: ['notifications-center'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications-feed'] })
    },
  })

  const saveRulesMutation = useMutation({
    mutationFn: () => authedJson('/api/v1/notifications/reminder-rules', { method: 'PUT', body: JSON.stringify(rules) }),
    onSuccess: () => showToast(pickLang(lang, 'تم حفظ قواعد التذكير الذكي.', 'Smart reminder rules saved.', 'Règles de rappel enregistrées.')),
  })

  const runRemindersMutation = useMutation({
    mutationFn: () => authedJson<SmartReminderRunSummaryDto>('/api/v1/notifications/run-reminders', { method: 'POST' }),
    onSuccess: (s) => {
      const total = s.designRemindersSent + s.caseOverdueRemindersSent + s.supplierOverdueRemindersSent + s.lowStockRemindersSent + s.receivablesRemindersSent
      showToast(pickLang(lang, `تم فحص التذكيرات الذكية — تم إرسال ${total} تنبيه جديد بدون تكرار.`, `Smart reminders checked — ${total} new alert(s) sent.`, `Rappels vérifiés — ${total} nouvelle(s) alerte(s).`))
      void queryClient.invalidateQueries({ queryKey: ['notifications-center'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications-feed'] })
    },
  })

  const feed = feedQuery.data
  const items = feed?.items ?? []
  const catCounts = feed?.categoryUnreadCounts ?? {}

  const toggleBrowserPush = async (enabled: boolean) => {
    if (enabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => {})
    }
    setPrefs((p) => ({ ...p, browserPushEnabled: enabled }))
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-xl px-4 py-2.5 text-xs font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
          {toast}
        </div>
      )}

      {/* Top Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setTab('inbox')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${tab === 'inbox' ? 'btn-coral' : 'btn-surface'}`}>
            <BellRinging size={15} /> {pickLang(lang, 'مركز الإشعارات', 'Notification Center', 'Centre de notifications')} ({feed?.unreadCount ?? 0})
          </button>
          <button type="button" onClick={() => setTab('preferences')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${tab === 'preferences' ? 'btn-coral' : 'btn-surface'}`}>
            <Sliders size={15} /> {pickLang(lang, 'تفضيلات الإشعارات', 'My Settings', 'Mes préférences')}
          </button>
          {canManageReminders && (
            <button type="button" onClick={() => setTab('reminders')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${tab === 'reminders' ? 'btn-coral' : 'btn-surface'}`}>
              <Alarm size={15} /> {pickLang(lang, 'التذكيرات الذكية التلقائية', 'Smart Reminders', 'Rappels intelligents')}
            </button>
          )}
        </div>

        {tab === 'inbox' && (
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
              {pickLang(lang, 'غير المقروء فقط', 'Unread only', 'Non lues')}
            </label>
            <button type="button" onClick={() => markAllMutation.mutate()} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold">
              <Checks size={14} /> {pickLang(lang, 'تحديد الكل كمقروء', 'Mark All Read', 'Tout marquer lu')}
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: INBOX WITH 9 CATEGORY TABS */}
      {tab === 'inbox' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => {
              const cnt = c.key === 'All' ? (feed?.unreadCount ?? 0) : (catCounts[c.key] ?? 0)
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setCategory(c.key)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${category === c.key ? 'btn-coral' : 'btn-surface'}`}
                >
                  <span>{pickLang(lang, c.ar, c.en, c.fr)}</span>
                  {cnt > 0 && <span className="font-num rounded-full bg-black/15 px-1.5 text-[10px]">{cnt}</span>}
                </button>
              )
            })}
          </div>

          <SpotlightCard interactive={false} className="divide-y p-0" style={{ borderColor: 'var(--border-hairline)' }}>
            {feedQuery.isLoading ? (
              <div className="p-4">
                <ListRowsSkeleton rows={5} />
              </div>
            ) : items.length === 0 ? (
              <div className="py-12 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                <CheckCircle weight="duotone" size={34} className="mx-auto mb-2 opacity-50" />
                {pickLang(lang, 'لا توجد إشعارات في هذا التصنيف.', 'No notifications in this category.', 'Aucune notification dans cette catégorie.')}
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  onClick={() => {
                    if (!n.isRead) markReadMutation.mutate(n.id)
                    onSelectNotification(n)
                  }}
                  className="flex cursor-pointer items-start justify-between gap-3 p-4 transition hover:bg-[var(--bg-surface-2)]"
                  style={{ backgroundColor: !n.isRead ? 'var(--bg-teal-tint)' : undefined }}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--ink-secondary)' }}>
                        {n.category}
                      </span>
                      <span className="text-xs font-black">
                        {pickLang(lang, n.titleAr, n.titleEn ?? n.titleAr, n.titleFr ?? n.titleEn ?? n.titleAr)}
                      </span>
                    </div>
                    <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                      {pickLang(lang, n.bodyAr, n.bodyEn ?? n.bodyAr, n.bodyFr ?? n.bodyEn ?? n.bodyAr)}
                    </p>
                    <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtDate(n.createdAtUtc, lang)}</p>
                  </div>
                  {!n.isRead && <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: 'var(--accent-coral)' }} />}
                </div>
              ))
            )}
          </SpotlightCard>
        </div>
      )}

      {/* TAB 2: PER-USER NOTIFICATION PREFERENCES */}
      {tab === 'preferences' && (
        <SpotlightCard interactive={false} className="space-y-4 p-5">
          <h3 className="text-sm font-black">{pickLang(lang, 'قنوات استقبال الإشعارات', 'Notification Channels', 'Canaux de notification')}</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border p-3 text-xs font-bold" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <span>{pickLang(lang, 'إشعارات داخل النظام (In-App)', 'In-App Notifications', 'Notifications dans l’app')}</span>
              <input type="checkbox" checked={prefs.inAppEnabled} onChange={(e) => setPrefs((p) => ({ ...p, inAppEnabled: e.target.checked }))} />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-xl border p-3 text-xs font-bold" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <span>{pickLang(lang, 'إشعارات المتصفح (Browser Push)', 'Browser Push Notifications', 'Notifications navigateur')}</span>
              <input type="checkbox" checked={prefs.browserPushEnabled} onChange={(e) => void toggleBrowserPush(e.target.checked)} />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-xl border p-3 text-xs font-bold" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <span>{pickLang(lang, 'البريد الإلكتروني (عند تفعيل SMTP)', 'Email Alerts (when SMTP active)', 'E-mail (si SMTP actif)')}</span>
              <input type="checkbox" checked={prefs.emailEnabled} onChange={(e) => setPrefs((p) => ({ ...p, emailEnabled: e.target.checked }))} />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-xl border p-3 text-xs font-bold" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
              <span>{pickLang(lang, 'واتساب (عند تفعيل التكامل)', 'WhatsApp Alerts (when enabled)', 'WhatsApp (si activé)')}</span>
              <input type="checkbox" checked={prefs.whatsAppEnabled} onChange={(e) => setPrefs((p) => ({ ...p, whatsAppEnabled: e.target.checked }))} />
            </label>
          </div>

          <h3 className="pt-2 text-sm font-black">{pickLang(lang, 'التصنيفات المفعلة لي', 'Enabled Categories', 'Catégories activées')}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CATEGORIES.filter((c) => c.key !== 'All').map((c) => {
              const checked = prefs.enabledCategories.includes(c.key)
              return (
                <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-xs font-bold" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setPrefs((p) => ({
                      ...p,
                      enabledCategories: e.target.checked
                        ? [...p.enabledCategories, c.key]
                        : p.enabledCategories.filter((x) => x !== c.key),
                    }))}
                  />
                  <span>{pickLang(lang, c.ar, c.en, c.fr)}</span>
                </label>
              )
            })}
          </div>

          <button type="button" disabled={savePrefsMutation.isPending} onClick={() => savePrefsMutation.mutate()} className="btn-coral cursor-pointer rounded-xl px-5 py-2 text-xs font-bold">
            {pickLang(lang, 'حفظ التفضيلات', 'Save Preferences', 'Enregistrer')}
          </button>
        </SpotlightCard>
      )}

      {/* TAB 3: SMART REMINDERS CONFIG */}
      {tab === 'reminders' && canManageReminders && (
        <SpotlightCard interactive={false} className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black">{pickLang(lang, 'إعدادات التذكيرات الذكية التلقائية (بدون تكرار)', 'Smart Automated Reminders (Deduplicated)', 'Rappels intelligents automatiques')}</h3>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {pickLang(lang, 'يتم الفحص تلقائياً كل 15 دقيقة مع منع إرسال إشعارات متكررة لنفس الحدث.', 'Evaluated automatically every 15 minutes with strict deduplication.', 'Évalué toutes les 15 minutes sans doublons.')}
              </p>
            </div>
            <button
              type="button"
              disabled={runRemindersMutation.isPending}
              onClick={() => runRemindersMutation.mutate()}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              <Play weight="fill" size={13} /> {pickLang(lang, 'تشغيل الفحص الآن', 'Run Check Now', 'Vérifier maintenant')}
            </button>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
            <input type="checkbox" checked={rules.isEnabled} onChange={(e) => setRules((r) => ({ ...r, isEnabled: e.target.checked }))} />
            {pickLang(lang, 'تفعيل التذكيرات التلقائية للمعمل', 'Enable Automated Smart Reminders', 'Activer les rappels automatiques')}
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'تذكير أول لموافقة التصميم (ساعة)', '1st Design Approval Reminder (hrs)', '1er rappel conception (h)')}</label>
              <input type="number" min="1" value={rules.designApprovalFirstHours} onChange={(e) => setRules((r) => ({ ...r, designApprovalFirstHours: Number(e.target.value) || 24 }))} className={inputCls} style={inputStyle} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'تذكير ثانٍ عاجل للتصميم (ساعة)', '2nd Urgent Design Reminder (hrs)', '2e rappel urgent (h)')}</label>
              <input type="number" min="2" value={rules.designApprovalSecondHours} onChange={(e) => setRules((r) => ({ ...r, designApprovalSecondHours: Number(e.target.value) || 48 }))} className={inputCls} style={inputStyle} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'فاصل تنبيه الحالات المتأخرة (ساعة)', 'Overdue Case Interval (hrs)', 'Intervalle retard cas (h)')}</label>
              <input type="number" min="1" value={rules.caseOverdueReminderHours} onChange={(e) => setRules((r) => ({ ...r, caseOverdueReminderHours: Number(e.target.value) || 24 }))} className={inputCls} style={inputStyle} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'فاصل تنبيه تأخر الموردين (ساعة)', 'Overdue Supplier Interval (hrs)', 'Intervalle retard fournisseur (h)')}</label>
              <input type="number" min="1" value={rules.supplierOverdueReminderHours} onChange={(e) => setRules((r) => ({ ...r, supplierOverdueReminderHours: Number(e.target.value) || 24 }))} className={inputCls} style={inputStyle} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'فاصل تنبيه انخفاض المخزون (ساعة)', 'Low Stock Interval (hrs)', 'Intervalle stock faible (h)')}</label>
              <input type="number" min="1" value={rules.lowStockReminderHours} onChange={(e) => setRules((r) => ({ ...r, lowStockReminderHours: Number(e.target.value) || 24 }))} className={inputCls} style={inputStyle} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'تأخر تحصيل الفواتير بعد (يوم)', 'Overdue Receivables Threshold (days)', 'Seuil créances échues (j)')}</label>
              <input type="number" min="1" value={rules.receivablesOverdueDays} onChange={(e) => setRules((r) => ({ ...r, receivablesOverdueDays: Number(e.target.value) || 30 }))} className={inputCls} style={inputStyle} />
            </div>
          </div>

          <button type="button" disabled={saveRulesMutation.isPending} onClick={() => saveRulesMutation.mutate()} className="btn-coral cursor-pointer rounded-xl px-5 py-2 text-xs font-bold">
            {pickLang(lang, 'حفظ قواعد التذكير', 'Save Smart Reminder Rules', 'Enregistrer les règles')}
          </button>
        </SpotlightCard>
      )}
    </div>
  )
}
