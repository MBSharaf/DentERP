import { EnvelopeSimple, MapPin, Phone } from '@phosphor-icons/react'
import type { MouseEvent, ReactNode } from 'react'
import { LEGAL_DOCS, OFFICE_ADDRESS, OFFICE_MAP_URL, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_INTL } from '../content/legalDocs'
import type { Lang } from '../i18n/translations'
import { appHref, legalPath, navigatePublic } from '../lib/publicRoutes'
import { BrandMark } from './BrandMark'

const POWERED_BY_URL = 'https://pharosline.com'
const COPYRIGHT_YEAR = 2026

interface SiteFooterProps {
  lang: Lang
  /** Compact: one line of links, used inside the signed-in app shell. */
  variant?: 'full' | 'compact'
}

/** Same-tab link to a public page that keeps middle-click / open-in-new-tab working. */
function PageLink({ href, children }: { href: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    navigatePublic(href)
  }
  return (
    <a href={appHref(href)} onClick={onClick} className="hover:underline" style={{ color: 'inherit' }}>
      {children}
    </a>
  )
}

function PoweredBy() {
  return (
    <span>
      Powered by{' '}
      <a
        href={POWERED_BY_URL}
        target="_blank"
        rel="noopener"
        className="font-bold hover:underline"
        style={{ color: 'var(--brand-teal-ink)' }}
      >
        Pharosline.com
      </a>
    </span>
  )
}

export function SiteFooter({ lang, variant = 'full' }: SiteFooterProps) {
  const isAr = lang === 'ar'
  const companyLinks = [
    { href: '/about', label: isAr ? 'من نحن' : 'About us' },
    { href: '/contact', label: isAr ? 'تواصل معنا' : 'Contact us' },
  ]
  const legalLinks = LEGAL_DOCS.map((d) => ({ href: legalPath(d.slug), label: d.title[lang] }))
  const copyright = isAr ? `© ${COPYRIGHT_YEAR} تاج. جميع الحقوق محفوظة.` : `© ${COPYRIGHT_YEAR} Denttag. All rights reserved.`

  if (variant === 'compact') {
    return (
      <footer
        className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3 text-[11px]"
        style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
      >
        <span>{copyright}</span>
        <nav aria-label={isAr ? 'روابط الموقع' : 'Site links'} className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
          {[...companyLinks, ...legalLinks].map((l) => (
            <PageLink key={l.href} href={l.href}>
              {l.label}
            </PageLink>
          ))}
        </nav>
        <PoweredBy />
      </footer>
    )
  }

  return (
    <footer className="border-t text-xs" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}>
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <BrandMark size={28} />
            <span className="text-sm font-extrabold" style={{ color: 'var(--ink-primary)' }}>
              {isAr ? 'تاج' : 'Denttag'}
            </span>
          </div>
          <p className="leading-6">
            {isAr
              ? 'نظام سحابي متكامل لإدارة معامل الأسنان في مصر: الحالات، الإنتاج، الفواتير، والحسابات.'
              : 'An all-in-one cloud system for dental labs in Egypt: cases, production, invoicing and accounting.'}
          </p>
        </div>

        <nav aria-label={isAr ? 'الشركة' : 'Company'} className="space-y-2">
          <h2 className="text-xs font-extrabold" style={{ color: 'var(--ink-primary)' }}>
            {isAr ? 'الشركة' : 'Company'}
          </h2>
          <ul className="space-y-1.5">
            {companyLinks.map((l) => (
              <li key={l.href}>
                <PageLink href={l.href}>{l.label}</PageLink>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={isAr ? 'السياسات' : 'Policies'} className="space-y-2">
          <h2 className="text-xs font-extrabold" style={{ color: 'var(--ink-primary)' }}>
            {isAr ? 'السياسات' : 'Policies'}
          </h2>
          <ul className="space-y-1.5">
            {legalLinks.map((l) => (
              <li key={l.href}>
                <PageLink href={l.href}>{l.label}</PageLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-2">
          <h2 className="text-xs font-extrabold" style={{ color: 'var(--ink-primary)' }}>
            {isAr ? 'تواصل معنا' : 'Get in touch'}
          </h2>
          <ul className="space-y-1.5">
            <li className="flex items-center gap-1.5">
              <EnvelopeSimple size={14} weight="duotone" />
              <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:underline" dir="ltr">
                {SUPPORT_EMAIL}
              </a>
            </li>
            <li className="flex items-center gap-1.5">
              <Phone size={14} weight="duotone" />
              <a href={`tel:${SUPPORT_PHONE_INTL}`} className="hover:underline" dir="ltr">
                {SUPPORT_PHONE}
              </a>
            </li>
            <li className="flex items-start gap-1.5">
              <MapPin size={14} weight="duotone" className="mt-0.5 shrink-0" />
              <a href={OFFICE_MAP_URL} target="_blank" rel="noopener" className="hover:underline">
                {OFFICE_ADDRESS[lang]}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div
        className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t px-5 py-4 text-[11px]"
        style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
      >
        <span>{copyright}</span>
        <PoweredBy />
      </div>
    </footer>
  )
}
