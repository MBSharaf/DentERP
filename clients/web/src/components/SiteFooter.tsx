import { EnvelopeSimple, MapPin, Phone } from '@phosphor-icons/react'
import type { MouseEvent, ReactNode } from 'react'
import { LEGAL_DOCS, OFFICE_ADDRESS, OFFICE_MAP_URL, pickLegal, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_INTL } from '../content/legalDocs'
import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'
import { appHref, legalPath, navigatePublic } from '../lib/publicRoutes'
import { BrandMark, BrandWordmark } from './BrandMark'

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
    { href: '/home', label: pickLang(lang, 'الموقع الرئيسي', 'Home', 'Accueil') },
    { href: '/about', label: pickLang(lang, 'من نحن', 'About us', 'À propos') },
    { href: '/contact', label: pickLang(lang, 'تواصل معنا', 'Contact us', 'Nous contacter') },
    { href: '/signup', label: pickLang(lang, 'ابدأ مجاناً 30 يوم', '30-Day Free Trial', 'Essai gratuit 30 j') },
  ]
  const legalLinks = LEGAL_DOCS.map((d) => ({ href: legalPath(d.slug), label: pickLegal(d.title, lang) }))
  const copyright = pickLang(
    lang,
    `© ${COPYRIGHT_YEAR} دنت تاج. جميع الحقوق محفوظة.`,
    `© ${COPYRIGHT_YEAR} Denttag. All rights reserved.`,
    `© ${COPYRIGHT_YEAR} Denttag. Tous droits réservés.`,
  )

  if (variant === 'compact') {
    return (
      <footer
        className="mt-6 space-y-3 border-t pt-4 text-[11px]"
        style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
      >
        {/* Mobile: two even columns; wider screens: one centered wrapping row */}
        <nav
          aria-label={isAr ? 'روابط الموقع' : 'Site links'}
          className="grid grid-cols-2 gap-x-4 gap-y-2 font-semibold sm:flex sm:flex-wrap sm:justify-center sm:gap-x-5"
          style={{ color: 'var(--ink-secondary)' }}
        >
          {[...companyLinks, ...legalLinks].map((l) => (
            <PageLink key={l.href} href={l.href}>
              {l.label}
            </PageLink>
          ))}
        </nav>
        <div
          className="flex flex-col items-center gap-1 border-t pt-3 text-center sm:flex-row sm:justify-between"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <span>{copyright}</span>
          <PoweredBy />
        </div>
      </footer>
    )
  }

  return (
    <footer className="border-t text-xs" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}>
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-8 px-5 py-8 lg:grid-cols-4">
        <div className="col-span-2 space-y-2 lg:col-span-1">
          <div className="flex items-center gap-2">
            <BrandMark size={28} />
            <span className="text-sm font-extrabold" style={{ color: 'var(--ink-primary)' }}>
              <BrandWordmark lang={lang} />
            </span>
          </div>
          <p className="leading-6">
            {pickLang(
              lang,
              'نظام ERP السحابي المتكامل لإدارة معامل الأسنان: الحالات، المسارات الديناميكية، بوابة الطبيب، اعتماد 3D، التصنيع الخارجي، الفواتير والمحاسبة.',
              'All-in-one cloud ERP for dental labs: cases, dynamic workflows, Doctor Portal, 3D approvals, outsourcing, invoicing & accounting.',
              'ERP cloud tout-en-un pour laboratoires dentaires : cas, workflows, Portail Dentiste, 3D, sous-traitance et comptabilité.',
            )}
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

        <div className="col-span-2 space-y-2 lg:col-span-1">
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
        className="mx-auto flex max-w-6xl flex-col items-center gap-1 border-t px-5 py-4 text-center text-[11px] sm:flex-row sm:justify-between"
        style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
      >
        <span>{copyright}</span>
        <PoweredBy />
      </div>
    </footer>
  )
}
