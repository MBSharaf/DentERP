import { CheckCircle, DownloadSimple, Factory, WarningCircle } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { API_BASE_URL } from '../api/client'
import { fmtDate, OUTSOURCING_STATUS_META, pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'

interface PublicSupplierOrder {
  requestNumber: string
  labNameAr: string
  labNameEn: string
  labPhone?: string | null
  supplierName: string
  status: number
  technicalInstructions: string
  expectedDeliveryDateUtc: string
  items: { toothNumbersCsv: string; serviceName: string; material: string; shade: string; quantitySent: number; quantityReceived: number }[]
  files: { id: string; fileKind: string; fileName: string; sizeBytes: number }[]
}

/** Public token-scoped page for external suppliers (/supplier-order/:token). Exposes ONLY authorized order files & technical specs. */
export default function SupplierShareView({ token, lang, onSelectLang }: { token: string; lang: Lang; onSelectLang?: (l: Lang) => void }) {
  const [order, setOrder] = useState<PublicSupplierOrder | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ackNote, setAckNote] = useState('')
  const [acking, setAcking] = useState(false)
  const [ackedMsg, setAckedMsg] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/public/outsourcing/${encodeURIComponent(token)}`)
        if (!res.ok) {
          const b = (await res.json().catch(() => null)) as { detail?: string } | null
          throw new Error(b?.detail ?? 'Link expired or invalid.')
        }
        const data = (await res.json()) as PublicSupplierOrder
        if (!cancelled) setOrder(data)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Unable to load order')
      }
    })()
    return () => { cancelled = true }
  }, [token])

  const acknowledge = async () => {
    setAcking(true)
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/public/outsourcing/${encodeURIComponent(token)}/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: ackNote.trim() || null }),
      })
      if (res.ok) {
        setOrder((await res.json()) as PublicSupplierOrder)
        setAckedMsg(pickLang(lang, 'تم تأكيد استلام الطلب بنجاح!', 'Order acknowledged successfully!', 'Commande confirmée !'))
      }
    } finally {
      setAcking(false)
    }
  }

  if (error) {
    return (
      <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="flex min-h-screen items-center justify-center p-4" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}>
        <div className="card-surface max-w-md space-y-3 rounded-2xl p-6 text-center">
          <WarningCircle weight="duotone" size={44} className="mx-auto" style={{ color: 'var(--accent-coral)' }} />
          <h2 className="text-base font-black">{pickLang(lang, 'رابط التصنيع غير متاح', 'Manufacturing Link Unavailable', 'Lien indisponible')}</h2>
          <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>{error}</p>
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 text-xs" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-muted)' }}>
        {pickLang(lang, 'جاري تحميل طلب التصنيع...', 'Loading manufacturing order...', 'Chargement...')}
      </div>
    )
  }

  const st = OUTSOURCING_STATUS_META[order.status] ?? OUTSOURCING_STATUS_META[0]

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen p-4" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="card-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <div className="flex items-center gap-2.5">
            <Factory weight="duotone" size={26} style={{ color: 'var(--brand-teal-ink)' }} />
            <div>
              <h1 className="text-base font-black">{pickLang(lang, order.labNameAr, order.labNameEn)}</h1>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {pickLang(lang, 'بوابة ملفات المورد', 'Supplier Order Portal', 'Portail Fournisseur')} · {order.supplierName}
              </p>
            </div>
          </div>
          {onSelectLang && (
            <div className="flex overflow-hidden rounded-xl border text-[11px] font-bold" style={{ borderColor: 'var(--border-hairline)' }}>
              {(['ar', 'en', 'fr'] as Lang[]).map((l) => (
                <button key={l} type="button" onClick={() => onSelectLang(l)} className="cursor-pointer px-2 py-1 uppercase" style={{ backgroundColor: lang === l ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)', color: lang === l ? '#fff' : 'var(--ink-secondary)' }}>{l}</button>
              ))}
            </div>
          )}
        </div>

        <div className="card-surface space-y-4 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-num text-lg font-black" dir="ltr">{order.requestNumber}</div>
              <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {pickLang(lang, 'موعد التسليم المتوقع:', 'Expected Delivery:', 'Livraison prévue :')} {fmtDate(order.expectedDeliveryDateUtc, lang)}
              </div>
            </div>
            <span className={`rounded-xl px-3 py-1 text-xs font-bold ${st.cls}`}>{pickLang(lang, st.ar, st.en, st.fr)}</span>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xs font-black">{pickLang(lang, 'البنود المطلوب تصنيعها', 'Items to Manufacture', 'Éléments à fabriquer')}</h2>
            {order.items.map((it, idx) => (
              <div key={idx} className="rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <b>{it.serviceName}</b> · {it.material} · {pickLang(lang, 'اللون:', 'Shade:', 'Teinte :')} <b>{it.shade}</b> · {pickLang(lang, 'الأسنان:', 'Teeth:', 'Dents :')} <bdi dir="ltr">{it.toothNumbersCsv}</bdi> ({it.quantitySent})
              </div>
            ))}
          </div>

          <div className="rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
            <div className="mb-1 font-black">{pickLang(lang, 'التعليمات الفنية', 'Technical Instructions', 'Instructions techniques')}</div>
            <p className="whitespace-pre-wrap">{order.technicalInstructions}</p>
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-black">{pickLang(lang, 'ملفات التصميم المصرح بتحميلها', 'Authorized Manufacturing Files', 'Fichiers autorisés')}</h2>
            {order.files.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{pickLang(lang, 'لا توجد ملفات مرفقة.', 'No files attached.', 'Aucun fichier joint.')}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {order.files.map((f) => (
                  <a
                    key={f.id}
                    href={`${API_BASE_URL}/api/v1/public/outsourcing/${encodeURIComponent(token)}/files/${f.id}`}
                    className="btn-coral inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                  >
                    <DownloadSimple size={15} /> <bdi dir="ltr">{f.fileName}</bdi> ({Math.ceil(f.sizeBytes / 1024)} KB)
                  </a>
                ))}
              </div>
            )}
          </div>

          {ackedMsg && (
            <div className="rounded-xl px-3 py-2 text-xs font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
              {ackedMsg}
            </div>
          )}

          {order.status <= 2 && (
            <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <input
                value={ackNote}
                onChange={(e) => setAckNote(e.target.value)}
                placeholder={pickLang(lang, 'ملاحظة تأكيد الاستلام (اختياري)...', 'Acknowledgement note (optional)...', 'Note de confirmation (optionnel)...')}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
              />
              <button type="button" disabled={acking} onClick={() => void acknowledge()} className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold">
                <CheckCircle weight="fill" size={16} /> {pickLang(lang, 'تأكيد استلام الطلب والملفات', 'Acknowledge Order & Files', 'Confirmer réception')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
