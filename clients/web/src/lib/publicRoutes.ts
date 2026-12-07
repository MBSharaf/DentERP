import { useSyncExternalStore } from 'react'
import { findLegalDoc, type LegalSlug } from '../content/legalDocs'

/**
 * Tiny path router for the public pages (/about, /contact, /legal/<slug>).
 * The rest of the app is state-driven, so these are the only real URLs; nginx serves
 * index.html for every path, so they also work on a full reload or a shared link.
 */
export type PublicRoute =
  | { kind: 'about' }
  | { kind: 'contact' }
  | { kind: 'legal'; slug: LegalSlug }

const LEGAL_PREFIX = '/legal/'
const NAVIGATE_EVENT = 'denttag:navigate'

export function parsePublicRoute(pathname: string): PublicRoute | null {
  // Trailing slashes, so "/about/" and "/about" are the same page.
  // Matches the "/" in "/about/"; nothing in "/about".
  // Try it: https://regex101.com/?regex=%5C%2F%2B%24&testString=%2Fabout%2F&flavor=javascript
  const path = pathname.replace(/\/+$/, '').toLowerCase()
  if (path === '/about') return { kind: 'about' }
  if (path === '/contact') return { kind: 'contact' }
  if (path.startsWith(LEGAL_PREFIX)) {
    const doc = findLegalDoc(path.slice(LEGAL_PREFIX.length))
    if (doc) return { kind: 'legal', slug: doc.slug }
  }
  return null
}

export function legalPath(slug: LegalSlug): string {
  return `${LEGAL_PREFIX}${slug}`
}

/** Client-side navigation; pass '/' to leave the public pages and go back to the app. */
export function navigatePublic(path: string): void {
  if (window.location.pathname === path) return
  window.history.pushState(null, '', path)
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
  window.scrollTo({ top: 0 })
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange)
  window.addEventListener(NAVIGATE_EVENT, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(NAVIGATE_EVENT, onChange)
  }
}

function getPathname(): string {
  return window.location.pathname
}

/** The public page for the current URL, or null when the app itself should render. */
export function usePublicRoute(): PublicRoute | null {
  const pathname = useSyncExternalStore(subscribe, getPathname)
  return parsePublicRoute(pathname)
}
