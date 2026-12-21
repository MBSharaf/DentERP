import { useQueryClient, type Query } from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'
import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'

/** A query on screen whose last load failed (inactive or background queries are ignored). */
const isVisibleFailure = (query: Query) => query.state.status === 'error' && query.getObserversCount() > 0

/**
 * One notice for any data on the current screen that failed to load, with a retry for all of it.
 * It sits above every screen, so a failed list is never just an empty page.
 */
export function QueryErrorNotice({ lang }: { lang: Lang }) {
  const queryClient = useQueryClient()
  const cache = queryClient.getQueryCache()
  const subscribe = useCallback((onChange: () => void) => cache.subscribe(onChange), [cache])
  const failedCount = useSyncExternalStore(subscribe, () => cache.findAll({ predicate: isVisibleFailure }).length)

  if (failedCount === 0) return null
  const retry = () => void queryClient.refetchQueries({ predicate: isVisibleFailure })

  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold"
      style={{ backgroundColor: 'var(--semantic-warning-bg)', borderColor: 'var(--semantic-warning)', color: 'var(--semantic-warning)' }}
    >
      <span>
        {pickLang(
          lang,
          'فيه بيانات في الشاشة دي ما اتحملتش. اتأكد من الإنترنت وجرّب تاني.',
          'Some data on this screen did not load. Check your connection and try again.',
          "Certaines données n'ont pas pu être chargées. Vérifiez votre connexion et réessayez.",
        )}
      </span>
      <button type="button" onClick={retry} className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold">
        {pickLang(lang, 'إعادة المحاولة', 'Retry', 'Réessayer')}
      </button>
    </div>
  )
}
