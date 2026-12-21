import { pickLang } from '../../../api/enums'
import { ImageSquare, Stamp, Trash } from '../../../components/icons'
import type { Lang } from '../../../i18n/translations'
import type { BrandAsset } from '../types'

const ACCEPTED = 'image/png,image/jpeg,image/webp'

interface BrandAssetCardProps {
  lang: Lang
  kind: BrandAsset
  imageUrl: string | null
  hasImage: boolean
  isBusy: boolean
  onUpload: (file: File) => void
  onDelete: () => void
}

/** Upload, preview or remove the lab's logo or stamp. */
export function BrandAssetCard({ lang, kind, imageUrl, hasImage, isBusy, onUpload, onDelete }: BrandAssetCardProps) {
  const isLogo = kind === 'logo'
  const title = isLogo ? pickLang(lang, 'لوجو المعمل', 'Lab Logo') : pickLang(lang, 'ختم المعمل', 'Lab Stamp')
  const Placeholder = isLogo ? ImageSquare : Stamp

  return (
    <div className="flex items-center justify-between rounded-2xl border p-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
      <div className="flex items-center gap-2.5">
        {imageUrl ? (
          <img src={imageUrl} alt={title} loading="lazy" decoding="async" className="h-10 w-10 rounded-xl bg-white object-contain p-1" />
        ) : (
          <Placeholder size={28} style={{ color: 'var(--brand-teal-ink)' }} />
        )}
        <div className="text-xs">
          <p className="font-bold">{title}</p>
          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            PNG / JPG / WEBP
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <label className="btn-surface cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold focus-within:ring-2 focus-within:ring-[var(--brand-teal)]">
          {pickLang(lang, 'رفع', 'Upload')}
          <input
            type="file"
            accept={ACCEPTED}
            disabled={isBusy}
            aria-label={pickLang(lang, `رفع ${title}`, `Upload ${title}`)}
            className="sr-only"
            onChange={(e) => {
              const input = e.currentTarget
              const file = input.files?.[0]
              if (file) onUpload(file)
              input.value = ''
            }}
          />
        </label>
        {hasImage && (
          <button
            type="button"
            disabled={isBusy}
            aria-label={pickLang(lang, `حذف ${title}`, `Delete ${title}`)}
            onClick={onDelete}
            className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg disabled:opacity-50"
            style={{ color: 'var(--accent-coral-ink)' }}
          >
            <Trash size={13} />
          </button>
        )}
      </div>
    </div>
  )
}
