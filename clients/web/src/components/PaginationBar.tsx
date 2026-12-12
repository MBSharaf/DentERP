import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'

interface PaginationBarProps {
  lang: Lang
  page: number
  pageSize: number
  totalCount: number
  onPageChange: (nextPage: number) => void
  isFetching?: boolean
}

export function PaginationBar({
  lang,
  page,
  pageSize,
  totalCount,
  onPageChange,
  isFetching = false,
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  if (totalCount <= pageSize && page === 1) return null

  const from = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, totalCount)
  const isRtl = lang === 'ar'
  const PrevIcon = isRtl ? CaretRight : CaretLeft
  const NextIcon = isRtl ? CaretLeft : CaretRight

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-surface-2)',
        color: 'var(--ink-secondary)',
      }}
    >
      <span className="font-num font-semibold">
        {pickLang(
          lang,
          `عرض ${from}–${to} من ${totalCount}`,
          `Showing ${from}–${to} of ${totalCount}`,
          `Affichage ${from}–${to} sur ${totalCount}`,
        )}
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1 || isFetching}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45"
        >
          <PrevIcon size={13} weight="bold" />
          {pickLang(lang, 'السابق', 'Prev', 'Préc.')}
        </button>

        <span className="font-num px-2 font-bold" style={{ color: 'var(--ink-primary)' }}>
          {page} / {totalPages}
        </span>

        <button
          type="button"
          disabled={page >= totalPages || isFetching}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45"
        >
          {pickLang(lang, 'التالي', 'Next', 'Suiv.')}
          <NextIcon size={13} weight="bold" />
        </button>
      </div>
    </div>
  )
}
