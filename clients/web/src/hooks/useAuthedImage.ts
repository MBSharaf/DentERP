import { useEffect } from 'react'
import { fetchAuthedBlobUrl } from '../api/client'

/**
 * Loads a signed-in image (logo, stamp) as a blob URL while `enabled`, reloading when `version`
 * changes, and frees the URL when it is replaced or the component unmounts.
 */
export function useAuthedImage(path: string, enabled: boolean, version: number, onUrl: (url: string | null) => void): void {
  useEffect(() => {
    if (!enabled) {
      onUrl(null)
      return
    }
    let cancelled = false
    let url: string | null = null
    void fetchAuthedBlobUrl(path).then((next) => {
      if (cancelled) {
        if (next) URL.revokeObjectURL(next)
        return
      }
      url = next
      onUrl(next)
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [path, enabled, version, onUrl])
}
