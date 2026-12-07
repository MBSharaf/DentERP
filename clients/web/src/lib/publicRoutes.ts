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
/** Vite base path without its trailing slash: '' in production, '/DentERP' on the GitHub Pages preview. */
// The regex drops one trailing slash: "/DentERP/" becomes "/DentERP", "/" becomes "".
// Try it: https://regex101.com/?regex=%5C%2F%24&testString=%2FDentERP%2F&flavor=javascript
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '')
const NAVIGATE_EVENT = 'denttag:navigate'

/** Real URL for an in-app path, e.g. '/about' becomes '/DentERP/about' on the preview. */
export function appHref(path: string): string {
  return `${BASE}${path}`
}

export function parsePublicRoute(rawPathname: string): PublicRoute | null {
  const pathname = BASE && rawPathname.startsWith(BASE) ? rawPathname.slice(BASE.length) : rawPathname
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
  const href = appHref(path)
  if (window.location.pathname === href) return
  window.history.pushState(null, '', href)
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
