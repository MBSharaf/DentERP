import { useSyncExternalStore } from 'react'
import { findLegalDoc, type LegalSlug } from '../content/legalDocs'

/**
 * Tiny path router for the public pages (/home, /login, /signup, /about, /contact, /legal/<slug>,
 * /doctor-portal/<token>, /supplier-order/<token>).
 * nginx / SPA fallback serves index.html for every path, so shared links and full reloads work seamlessly.
 */
export type PublicRoute =
  | { kind: 'home' }
  | { kind: 'auth'; mode: 'login' | 'register' }
  | { kind: 'about' }
  | { kind: 'contact' }
  | { kind: 'legal'; slug: LegalSlug }
  | { kind: 'doctor-portal'; token: string }
  | { kind: 'supplier-order'; token: string }

const LEGAL_PREFIX = '/legal/'
const DOCTOR_PORTAL_PREFIX = '/doctor-portal/'
const SUPPLIER_ORDER_PREFIX = '/supplier-order/'
/** Vite base path without its trailing slash: '' in production, '/DentERP' on the GitHub Pages preview. */
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '')
const NAVIGATE_EVENT = 'denttag:navigate'

/** Real URL for an in-app path, e.g. '/about' becomes '/DentERP/about' on the preview. */
export function appHref(path: string): string {
  return `${BASE}${path}`
}

export function parsePublicRoute(rawPathname: string): PublicRoute | null {
  const pathname = BASE && rawPathname.startsWith(BASE) ? rawPathname.slice(BASE.length) : rawPathname
  const trimmed = pathname.replace(/\/+$/, '')
  const lower = trimmed.toLowerCase()
  if (lower === '/home' || lower === '/website') return { kind: 'home' }
  if (lower === '/login' || lower === '/signin') return { kind: 'auth', mode: 'login' }
  if (lower === '/signup' || lower === '/register') return { kind: 'auth', mode: 'register' }
  if (lower === '/about') return { kind: 'about' }
  if (lower === '/contact') return { kind: 'contact' }
  if (lower.startsWith(LEGAL_PREFIX)) {
    const doc = findLegalDoc(lower.slice(LEGAL_PREFIX.length))
    if (doc) return { kind: 'legal', slug: doc.slug }
  }
  if (lower.startsWith(DOCTOR_PORTAL_PREFIX)) {
    const token = safeDecode(trimmed.slice(DOCTOR_PORTAL_PREFIX.length)).trim()
    if (token) return { kind: 'doctor-portal', token }
  }
  if (lower.startsWith(SUPPLIER_ORDER_PREFIX)) {
    const token = safeDecode(trimmed.slice(SUPPLIER_ORDER_PREFIX.length)).trim()
    if (token) return { kind: 'supplier-order', token }
  }
  return null
}

export function legalPath(slug: LegalSlug): string {
  return `${LEGAL_PREFIX}${slug}`
}

/** Client-side navigation; pass '/' to return to the root landing or signed-in workspace. */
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

/** The public page for the current URL, or null when the root view should render. */
export function usePublicRoute(): PublicRoute | null {
  const pathname = useSyncExternalStore(subscribe, getPathname)
  return parsePublicRoute(pathname)
}

/** A malformed escape such as "%E0%A4%A" in a pasted link must not crash the app at startup. */
function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
