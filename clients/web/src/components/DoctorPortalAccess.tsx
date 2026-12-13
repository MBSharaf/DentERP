import {
  Check,
  Copy,
  Eye,
  Key,
  LinkSimple,
  ShieldCheck,
  Sliders,
  Trash,
  WhatsappLogo,
  X,
} from './icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedJson } from '../api/client'
import { fmtDate, pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'
import { appHref } from '../lib/publicRoutes'

const MIN_PASSWORD_LENGTH = 8

interface PortalAccessDto {
  enabled: boolean
  phone?: string | null
  userId?: string | null
  mustChangePassword: boolean
}

interface DoctorPortalLinkDto {
  hasActiveLink: boolean
  linkId?: string | null
  token?: string | null
  expiresAtUtc?: string | null
  createdAtUtc?: string | null
  lastAccessedAtUtc?: string | null
  accessCount: number
}

interface DoctorPortalSettingsDto {
  showProductionTimeline: boolean
  showPatientInformation: boolean
  showDesigns: boolean
  allowFileDownloads: boolean
  allowComments: boolean
  allowModificationRequests: boolean
  allowDesignApproval: boolean
  showDeliveredCases: boolean
}

const DEFAULT_SETTINGS: DoctorPortalSettingsDto = {
  showProductionTimeline: true,
  showPatientInformation: true,
  showDesigns: true,
  allowFileDownloads: true,
  allowComments: true,
  allowModificationRequests: true,
  allowDesignApproval: true,
  showDeliveredCases: true,
}

const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs'
const inputStyle = {
  backgroundColor: 'var(--bg-surface-2)',
  borderColor: 'var(--border-hairline)',
  color: 'var(--ink-primary)',
}

type ModalTab = 'link' | 'settings' | 'login'

/** Lab Management / Owner: Generate unique expiring Doctor Portal Link, configure 8 portal privacy settings, or manage mobile login. */
export function DoctorPortalAccess({
  lang,
  doctorId,
  defaultPhone,
  doctorName,
}: {
  lang: Lang
  doctorId: string
  defaultPhone: string
  doctorName?: string
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<ModalTab>('link')
  const [expiryDays, setExpiryDays] = useState<string>('90')
  const [copied, setCopied] = useState(false)
  const [phone, setPhone] = useState(defaultPhone)
  const [password, setPassword] = useState('')
  const [settingsForm, setSettingsForm] = useState<DoctorPortalSettingsDto>(DEFAULT_SETTINGS)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const linkQuery = useQuery({
    queryKey: ['doctor-portal-link', doctorId],
    queryFn: () => authedJson<DoctorPortalLinkDto>(`/api/v1/doctors/${doctorId}/portal-link`),
    enabled: open,
  })

  const settingsQuery = useQuery({
    queryKey: ['doctor-portal-settings', doctorId],
    queryFn: () => authedJson<DoctorPortalSettingsDto>(`/api/v1/lab/portal-settings?doctorId=${doctorId}`),
    enabled: open,
  })

  const accessQuery = useQuery({
    queryKey: ['doctor-portal-access', doctorId],
    queryFn: () => authedJson<PortalAccessDto>(`/api/v1/doctors/${doctorId}/portal-access`),
    enabled: open && tab === 'login',
  })

  useEffect(() => {
    if (settingsQuery.data) setSettingsForm(settingsQuery.data)
  }, [settingsQuery.data])

  const portalUrl = linkQuery.data?.token
    ? `${window.location.origin}${appHref(`/doctor-portal/${encodeURIComponent(linkQuery.data.token)}`)}`
    : ''

  const generateLinkMutation = useMutation({
    mutationFn: () =>
      authedJson<DoctorPortalLinkDto>(`/api/v1/doctors/${doctorId}/portal-link`, {
        method: 'POST',
        body: JSON.stringify({
          expiresInDays: Number(expiryDays),
        }),
      }),
    onSuccess: () => {
      setError(null)
      setNotice(pickLang(lang, 'تم إنشاء رابط بوابة الطبيب بنجاح.', 'Doctor portal link generated.', 'Lien du portail généré.'))
      void queryClient.invalidateQueries({ queryKey: ['doctor-portal-link', doctorId] })
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  /**
   * Opens the portal exactly as this doctor sees it. Uses the active link, or creates one first.
   * The tab is opened before the request so popup blockers treat it as a direct click.
   */
  const previewAsDoctor = async () => {
    const tab = window.open('about:blank', '_blank')
    try {
      const token = linkQuery.data?.hasActiveLink && linkQuery.data.token
        ? linkQuery.data.token
        : (await generateLinkMutation.mutateAsync()).token
      if (!token) throw new Error('')
      const url = `${window.location.origin}${appHref(`/doctor-portal/${encodeURIComponent(token)}`)}`
      if (tab) {
        tab.opener = null
        tab.location.href = url
      } else {
        window.location.assign(url)
      }
    } catch (e) {
      tab?.close()
      setError(e instanceof Error && e.message ? e.message : pickLang(lang, 'تعذر فتح البوابة.', 'Could not open the portal.', "Impossible d'ouvrir le portail."))
    }
  }

  const revokeLinkMutation = useMutation({
    mutationFn: () => authedJson(`/api/v1/doctors/${doctorId}/portal-link`, { method: 'DELETE' }),
    onSuccess: () => {
      setError(null)
      setNotice(pickLang(lang, 'تم إلغاء الرابط فوراً.', 'Portal link revoked immediately.', 'Lien révoqué immédiatement.'))
      void queryClient.invalidateQueries({ queryKey: ['doctor-portal-link', doctorId] })
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const saveSettingsMutation = useMutation({
    mutationFn: () =>
      authedJson<DoctorPortalSettingsDto>(`/api/v1/lab/portal-settings?doctorId=${doctorId}`, {
        method: 'PUT',
        body: JSON.stringify(settingsForm),
      }),
    onSuccess: () => {
      setError(null)
      setNotice(pickLang(lang, 'تم حفظ إعدادات بوابة الطبيب.', 'Doctor portal settings saved.', 'Paramètres du portail enregistrés.'))
      void queryClient.invalidateQueries({ queryKey: ['doctor-portal-settings', doctorId] })
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const enableLoginMutation = useMutation({
    mutationFn: () =>
      authedJson<PortalAccessDto>(`/api/v1/doctors/${doctorId}/portal-access`, {
        method: 'POST',
        body: JSON.stringify({ phone, password }),
      }),
    onSuccess: () => {
      setError(null)
      setPassword('')
      setNotice(pickLang(lang, 'تم حفظ بيانات الدخول.', 'Login credentials saved.', 'Identifiants enregistrés.'))
      void queryClient.invalidateQueries({ queryKey: ['doctor-portal-access', doctorId] })
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const disableLoginMutation = useMutation({
    mutationFn: () => authedJson(`/api/v1/doctors/${doctorId}/portal-access`, { method: 'DELETE' }),
    onSuccess: () => {
      setError(null)
      setNotice(pickLang(lang, 'تم إيقاف حساب الدخول.', 'Doctor login disabled.', 'Connexion désactivée.'))
      void queryClient.invalidateQueries({ queryKey: ['doctor-portal-access', doctorId] })
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Error'),
  })

  const copyLink = async () => {
    if (!portalUrl) return
    try {
      await navigator.clipboard.writeText(portalUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback ignored
    }
  }

  const shareWhatsApp = () => {
    if (!portalUrl) return
    const cleanPhone = (defaultPhone || '').replace(/\D+/g, '')
    const msg = pickLang(
      lang,
      `مرحباً د. ${doctorName ?? ''}، يمكنك متابعة حالاتك ومراجعة واعتماد التصميمات مباشرة عبر بوابتك الخاصة:\n${portalUrl}`,
      `Hello Dr. ${doctorName ?? ''}, track your cases and review/approve designs directly via your private portal:\n${portalUrl}`,
      `Bonjour Dr. ${doctorName ?? ''}, suivez vos cas et validez vos conceptions via votre portail privé :\n${portalUrl}`,
    )
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone.startsWith('0') ? `2${cleanPhone}` : cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`
    window.open(waUrl, '_blank', 'noopener,noreferrer')
  }

  const settingRows: { key: keyof DoctorPortalSettingsDto; ar: string; en: string; fr: string }[] = [
    { key: 'showProductionTimeline', ar: 'مشاهدة خط سير التصنيع (Production Timeline)', en: 'Show Production Timeline', fr: 'Afficher la chronologie de production' },
    { key: 'showPatientInformation', ar: 'مشاهدة اسم المريض (عند الإيقاف يظهر كود المريض فقط)', en: 'Show Patient Name (masked to Patient Code when off)', fr: 'Afficher le nom du patient (masqué en code si désactivé)' },
    { key: 'showDesigns', ar: 'مشاهدة التصميمات والنسخ', en: 'Show Designs & Versions', fr: 'Afficher les conceptions et versions' },
    { key: 'allowFileDownloads', ar: 'السماح بتحميل الملفات والمرفقات', en: 'Allow File Downloads', fr: 'Autoriser le téléchargement des fichiers' },
    { key: 'allowComments', ar: 'السماح بإرسال التعليقات والرسائل', en: 'Allow Comments & Messages', fr: 'Autoriser les commentaires et messages' },
    { key: 'allowModificationRequests', ar: 'السماح بطلب تعديل التصميم', en: 'Allow Design Modification Requests', fr: 'Autoriser les demandes de modification' },
    { key: 'allowDesignApproval', ar: 'السماح بالموافقة على التصميم', en: 'Allow Design Approval', fr: "Autoriser l'approbation des conceptions" },
    { key: 'showDeliveredCases', ar: 'عرض الحالات التي تم تسليمها', en: 'Show Delivered Cases', fr: 'Afficher les cas livrés' },
  ]

  const access = accessQuery.data

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPhone(defaultPhone)
          setNotice(null)
          setError(null)
          setOpen(true)
        }}
        className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
      >
        <LinkSimple size={15} />
        {pickLang(lang, 'إنشاء رابط بوابة الطبيب', 'Generate Doctor Portal Link', 'Lien Portail Dentiste')}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={() => setOpen(false)}>
          <div
            className="bento-card max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl p-5"
            style={{ backgroundColor: 'var(--bg-surface-solid)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck size={22} style={{ color: 'var(--brand-teal-ink)' }} />
                <div>
                  <h3 className="text-base font-black">
                    {pickLang(lang, 'بوابة الطبيب الخاصة', 'Doctor Private Portal', 'Portail Privé du Dentiste')}
                  </h3>
                  {doctorName && (
                    <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {doctorName}
                    </p>
                  )}
                </div>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="cursor-pointer rounded-lg p-1" aria-label="close">
                <X size={18} />
              </button>
            </div>

            {/* 3 Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b pb-2" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                onClick={() => { setTab('link'); setNotice(null); setError(null) }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${tab === 'link' ? 'btn-coral' : 'btn-surface'}`}
              >
                <LinkSimple size={14} />
                {pickLang(lang, 'الرابط الآمن', 'Portal Link', 'Lien sécurisé')}
              </button>
              <button
                type="button"
                onClick={() => { setTab('settings'); setNotice(null); setError(null) }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${tab === 'settings' ? 'btn-coral' : 'btn-surface'}`}
              >
                <Sliders size={14} />
                {pickLang(lang, 'إعدادات الخصوصية', 'Portal Settings', 'Paramètres')}
              </button>
              <button
                type="button"
                onClick={() => { setTab('login'); setNotice(null); setError(null) }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${tab === 'login' ? 'btn-coral' : 'btn-surface'}`}
              >
                <Key size={14} />
                {pickLang(lang, 'دخول بكلمة مرور', 'Mobile Login', 'Connexion mobile')}
              </button>
            </div>

            {notice && (
              <div className="rounded-xl px-3 py-2 text-xs font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                {notice}
              </div>
            )}
            {error && (
              <div className="rounded-xl px-3 py-2 text-xs font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                {error}
              </div>
            )}

            {/* TAB 1: SECURE PORTAL LINK */}
            {tab === 'link' && (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  {pickLang(
                    lang,
                    'رابط فريد وآمن يسمح للطبيب بمتابعة حالاته فقط واعتماد التصميمات والتواصل مع المعمل من الموبايل مباشرة دون الدخول للوحة تحكم المعمل.',
                    'A unique, revocable secure link allowing this doctor to track ONLY their own cases, approve designs, and message the lab from mobile without accessing the main ERP.',
                    'Lien unique et révocable permettant au dentiste de suivre uniquement ses propres cas, valider les conceptions et communiquer avec le laboratoire.',
                  )}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-teal-tint p-3">
                  <p className="min-w-[200px] flex-1 text-xs text-ink-secondary">
                    {pickLang(
                      lang,
                      'عايز تشوف البوابة زي ما الدكتور بيشوفها؟ الزرار ده بيفتحها في تاب جديد بصلاحيات الدكتور ده بس.',
                      'See the portal exactly as this doctor does. It opens in a new tab with this doctor’s access only.',
                      'Voyez le portail comme ce dentiste. Il s’ouvre dans un nouvel onglet avec ses seuls accès.',
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={generateLinkMutation.isPending}
                    onClick={() => void previewAsDoctor()}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    <Eye size={14} />
                    {pickLang(lang, 'افتح البوابة كأنك الدكتور', 'Preview as this doctor', 'Aperçu en tant que dentiste')}
                  </button>
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[160px] flex-1">
                    <label className="mb-1 block text-[11px] font-bold">
                      {pickLang(lang, 'مدة صلاحية الرابط', 'Link Expiry', 'Validité du lien')}
                    </label>
                    <select value={expiryDays} onChange={(e) => setExpiryDays(e.target.value)} className={inputCls} style={inputStyle}>
                      <option value="7">{pickLang(lang, '7 أيام', '7 days', '7 jours')}</option>
                      <option value="30">{pickLang(lang, '30 يوماً', '30 days', '30 jours')}</option>
                      <option value="90">{pickLang(lang, '90 يوماً (موصى به)', '90 days (Recommended)', '90 jours (Recommandé)')}</option>
                      <option value="365">{pickLang(lang, 'سنة كاملة', '1 year', '1 an')}</option>
                      <option value="730">{pickLang(lang, 'سنتان (الحد الأقصى)', '2 years (maximum)', '2 ans (maximum)')}</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={generateLinkMutation.isPending}
                    onClick={() => generateLinkMutation.mutate()}
                    className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    {linkQuery.data?.hasActiveLink
                      ? pickLang(lang, 'إنشاء رابط جديد (إلغاء القديم)', 'Regenerate Link', 'Régénérer le lien')
                      : pickLang(lang, 'إنشاء رابط البوابة', 'Generate Link', 'Générer le lien')}
                  </button>
                </div>

                {linkQuery.data?.hasActiveLink && portalUrl && (
                  <div className="space-y-3 rounded-2xl border p-3.5" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold" style={{ color: 'var(--semantic-success)' }}>
                        ● {pickLang(lang, 'الرابط نشط', 'Active Link', 'Lien actif')}
                      </span>
                      <span style={{ color: 'var(--ink-muted)' }}>
                        {linkQuery.data.expiresAtUtc
                          ? `${pickLang(lang, 'ينتهي:', 'Expires:', 'Expire :')} ${fmtDate(linkQuery.data.expiresAtUtc, lang)}`
                          : pickLang(lang, 'صلاحية مفتوحة', 'No expiry', 'Sans expiration')}
                        {' · '}
                        {pickLang(lang, `${linkQuery.data.accessCount} زيارة`, `${linkQuery.data.accessCount} visits`, `${linkQuery.data.accessCount} visites`)}
                      </span>
                    </div>

                    <input
                      readOnly
                      dir="ltr"
                      value={portalUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      className={inputCls}
                      style={{ ...inputStyle, fontFamily: 'monospace' }}
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void copyLink()}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
                      >
                        {copied ? <Check size={14} style={{ color: 'var(--semantic-success)' }} /> : <Copy size={14} />}
                        {copied
                          ? pickLang(lang, 'تم النسخ!', 'Copied!', 'Copié !')
                          : pickLang(lang, 'نسخ الرابط', 'Copy Link', 'Copier le lien')}
                      </button>

                      <button
                        type="button"
                        onClick={shareWhatsApp}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
                        style={{ backgroundColor: '#16A34A' }}
                      >
                        <WhatsappLogo size={16} />
                        {pickLang(lang, 'مشاركة عبر واتساب', 'Share via WhatsApp', 'Partager sur WhatsApp')}
                      </button>

                      <a
                        href={portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-surface inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold"
                      >
                        {pickLang(lang, 'فتح البوابة', 'Open Portal', 'Ouvrir')}
                      </a>

                      <button
                        type="button"
                        disabled={revokeLinkMutation.isPending}
                        onClick={() => revokeLinkMutation.mutate()}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold"
                        style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
                      >
                        <Trash size={14} />
                        {pickLang(lang, 'إلغاء الرابط', 'Revoke Link', 'Révoquer')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: PORTAL PRIVACY & CAPABILITY SETTINGS */}
            {tab === 'settings' && (
              <div className="space-y-2.5">
                {settingRows.map((row) => (
                  <label
                    key={row.key}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
                  >
                    <span className="font-semibold">{pickLang(lang, row.ar, row.en, row.fr)}</span>
                    <input
                      type="checkbox"
                      checked={settingsForm[row.key]}
                      onChange={(e) => setSettingsForm((prev) => ({ ...prev, [row.key]: e.target.checked }))}
                      className="h-4 w-4 accent-[#0D9488]"
                    />
                  </label>
                ))}
                <div className="pt-2">
                  <button
                    type="button"
                    disabled={saveSettingsMutation.isPending}
                    onClick={() => saveSettingsMutation.mutate()}
                    className="btn-coral cursor-pointer rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    {pickLang(lang, 'حفظ إعدادات البوابة', 'Save Portal Settings', 'Enregistrer les paramètres')}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: LEGACY MOBILE + PASSWORD LOGIN */}
            {tab === 'login' && (
              <div className="space-y-3">
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(
                    lang,
                    'يمكن للطبيب أيضاً الدخول برقم الموبايل وكلمة سر دائمة إذا رغبت.',
                    'Optionally enable mobile + password sign-in for this doctor.',
                    'Vous pouvez également activer la connexion mobile + mot de passe.',
                  )}
                </p>
                {access?.enabled && (
                  <div className="rounded-xl px-3 py-2 text-xs font-semibold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                    {pickLang(lang, 'مفعّل على رقم ', 'Enabled for ', 'Activé pour ')}
                    <bdi dir="ltr">{access.phone}</bdi>
                  </div>
                )}
                <label className="block text-xs font-semibold">{pickLang(lang, 'رقم الموبايل', 'Mobile', 'Téléphone')}</label>
                <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} style={inputStyle} />
                <label className="block text-xs font-semibold">
                  {access?.enabled
                    ? pickLang(lang, 'كلمة سر جديدة (لإعادة التعيين)', 'New password (to reset)', 'Nouveau mot de passe')
                    : pickLang(lang, 'كلمة السر الأولى (8 أحرف على الأقل)', 'First password (min 8 chars)', 'Premier mot de passe (min 8 car.)')}
                </label>
                <input type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} style={inputStyle} />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={enableLoginMutation.isPending || password.length < MIN_PASSWORD_LENGTH || !phone.trim()}
                    onClick={() => enableLoginMutation.mutate()}
                    className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    {pickLang(lang, 'حفظ الدخول', 'Save Login', 'Enregistrer')}
                  </button>
                  {access?.enabled && (
                    <button
                      type="button"
                      disabled={disableLoginMutation.isPending}
                      onClick={() => disableLoginMutation.mutate()}
                      className="cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
                      style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
                    >
                      {pickLang(lang, 'إيقاف الدخول', 'Disable Login', 'Désactiver')}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
