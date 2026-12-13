import { EnvelopeSimple, MapPin, Phone, WhatsappLogo } from './icons'
import type { MouseEvent, ReactNode } from 'react'
import { LEGAL_DOCS, OFFICE_ADDRESS, OFFICE_MAP_URL, pickLegal, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_INTL } from '../content/legalDocs'
import { pickLang } from '../api/enums'
import type { Lang } from '../i18n/translations'
import { appHref, legalPath, navigatePublic } from '../lib/publicRoutes'
import { BrandMark } from './BrandMark'

const POWERED_BY_URL = 'https://pharosline.com'
const COPYRIGHT_YEAR = 2026
/** Text, accent and rule colours on the charcoal footer (AA on #303841 and #222930). */
const FOOTER_TEXT = 'rgba(245, 245, 245, 0.74)'
const FOOTER_ACCENT = '#9FD0D3'
const FOOTER_RULE = 'rgba(255, 255, 255, 0.14)'

/** Wait up to 3 s (60 × 50 ms) for the landing page to render a section. */
const SECTION_WAIT_TRIES = 60
const SECTION_WAIT_STEP_MS = 50

/** Landing-page sections listed under "Product". */
const PRODUCT_ANCHORS = [
  { id: 'features', ar: 'المميزات', en: 'Features', fr: 'Fonctionnalités' },
  { id: 'journey', ar: 'رحلة الحالة', en: 'Case journey', fr: 'Parcours du cas' },
  { id: 'doctor-portal', ar: 'بوابة الطبيب', en: 'Doctor portal', fr: 'Portail dentiste' },
  { id: 'pricing', ar: 'الباقات والأسعار', en: 'Plans & pricing', fr: 'Offres et tarifs' },
  { id: 'faq', ar: 'الأسئلة الشائعة', en: 'FAQ', fr: 'FAQ' },
]

interface SiteFooterProps {
  lang: Lang
  /** Compact: one line of links, used inside the signed-in app shell. */
  variant?: 'full' | 'compact'
  /** Leave room at the bottom-end for the floating contact buttons of the landing page. */
  reserveDockSpace?: boolean
}

/** Same-tab link to a public page that keeps middle-click / open-in-new-tab working. */
function PageLink({ href, children }: { href: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    navigatePublic(href)
  }
  return (
    <a href={appHref(href)} onClick={onClick} className="transition-colors hover:text-white hover:underline" style={{ color: 'inherit' }}>
      {children}
    </a>
  )
}

function PoweredBy({ color = 'var(--brand-teal-ink)' }: { color?: string }) {
  return (
    <span>
      Powered by{' '}
      <a
        href={POWERED_BY_URL}
        target="_blank"
        rel="noopener"
        className="font-bold hover:underline"
        style={{ color }}
      >
        Pharosline.com
      </a>
    </span>
  )
}

export function SiteFooter({ lang, variant = 'full', reserveDockSpace = false }: SiteFooterProps) {
  const isAr = lang === 'ar'
  const companyLinks = [
    { href: '/home', label: pickLang(lang, 'الموقع الرئيسي', 'Home', 'Accueil') },
    { href: '/about', label: pickLang(lang, 'من نحن', 'About us', 'À propos') },
    { href: '/contact', label: pickLang(lang, 'تواصل معنا', 'Contact us', 'Nous contacter') },
    { href: '/signup', label: pickLang(lang, 'سجّل معملك', 'Register your lab', 'Inscrire votre labo') },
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
    <FullFooter lang={lang} companyLinks={companyLinks} legalLinks={legalLinks} copyright={copyright} reserveDockSpace={reserveDockSpace} />
  )
}

interface FooterLink {
  href: string
  label: string
}

interface FullFooterProps {
  lang: Lang
  companyLinks: FooterLink[]
  legalLinks: FooterLink[]
  copyright: string
  reserveDockSpace: boolean
}

/** Charcoal footer of the public pages: brand and offer, link columns, contact, and a large wordmark. */
function FullFooter({ lang, companyLinks, legalLinks, copyright, reserveDockSpace }: FullFooterProps) {
  const isAr = lang === 'ar'
  const whatsappHref = `https://wa.me/${SUPPORT_PHONE_INTL.replace('+', '')}`
  const productLinks = PRODUCT_ANCHORS.map((a) => ({ id: a.id, label: pickLang(lang, a.ar, a.en, a.fr) }))

  return (
    <footer className="relative overflow-hidden text-sm" style={{ background: 'var(--hero-card-bg)', color: FOOTER_TEXT }}>
      <div className="mx-auto grid max-w-[1240px] grid-cols-2 gap-x-6 gap-y-10 px-5 pt-14 pb-10 sm:px-6 lg:grid-cols-12">
        <div className="col-span-2 lg:col-span-4">
          <div className="flex items-center gap-2.5">
            <BrandMark size={34} variant="dark" />
            <span className="font-display text-lg font-extrabold text-white">
              {isAr ? (
                <>
                  دنت <span style={{ color: FOOTER_ACCENT }}>تاج</span>
                </>
              ) : (
                <>
                  Dent<span style={{ color: FOOTER_ACCENT }}>tag</span>
                </>
              )}
            </span>
          </div>
          <p className="mt-4 max-w-sm leading-7">
            {pickLang(
              lang,
              'نظام واحد لمعمل الأسنان: استلام الحالات، مسارات الإنتاج، بوابة الطبيب، المخزون، الفواتير والحسابات.',
              'One system for the dental lab: case intake, production workflows, doctor portal, stock, invoicing and accounting.',
              'Un seul système pour le laboratoire : réception des cas, production, portail dentiste, stock, facturation et comptabilité.',
            )}
          </p>
          <p className="mt-4 inline-flex rounded-full border px-3 py-1 text-xs font-bold" style={{ borderColor: FOOTER_RULE, color: FOOTER_ACCENT }}>
            {pickLang(
              lang,
              '3 باقات · لحد 3 شهور مجاناً مع الباقة السنوية',
              '3 plans · up to 3 free months on the annual plan',
              '3 offres · jusqu’à 3 mois offerts avec l’annuel',
            )}
          </p>
          <div className="mt-5 flex gap-2.5">
            <ContactCoin href={whatsappHref} label="WhatsApp" external>
              <WhatsappLogo size={18} />
            </ContactCoin>
            <ContactCoin href={`tel:${SUPPORT_PHONE_INTL}`} label={pickLang(lang, 'اتصل بينا', 'Call us', 'Appelez-nous')}>
              <Phone size={16} />
            </ContactCoin>
            <ContactCoin href={`mailto:${SUPPORT_EMAIL}`} label={pickLang(lang, 'ابعت إيميل', 'Email us', 'Écrivez-nous')}>
              <EnvelopeSimple size={16} />
            </ContactCoin>
          </div>
        </div>

        <FooterColumn title={pickLang(lang, 'المنتج', 'Product', 'Produit')} className="lg:col-span-2">
          {productLinks.map((l) => (
            <li key={l.id}>
              <SectionLink id={l.id}>{l.label}</SectionLink>
            </li>
          ))}
        </FooterColumn>

        <FooterColumn title={pickLang(lang, 'الشركة', 'Company', 'Société')} className="lg:col-span-2">
          {companyLinks.map((l) => (
            <li key={l.href}>
              <PageLink href={l.href}>{l.label}</PageLink>
            </li>
          ))}
        </FooterColumn>

        <FooterColumn title={pickLang(lang, 'السياسات', 'Policies', 'Politiques')} className="lg:col-span-2">
          {legalLinks.map((l) => (
            <li key={l.href}>
              <PageLink href={l.href}>{l.label}</PageLink>
            </li>
          ))}
        </FooterColumn>

        <FooterColumn title={pickLang(lang, 'العنوان', 'Office', 'Bureau')} className="col-span-2 sm:col-span-1 lg:col-span-2">
          <li className="flex items-start gap-2">
            <MapPin size={15} className="mt-1 shrink-0" />
            <a href={OFFICE_MAP_URL} target="_blank" rel="noopener" className="leading-6 transition-colors hover:text-white">
              {OFFICE_ADDRESS[lang]}
            </a>
          </li>
          <li dir="ltr" className="text-start">
            <a href={`tel:${SUPPORT_PHONE_INTL}`} className="font-num transition-colors hover:text-white">
              {SUPPORT_PHONE}
            </a>
          </li>
          <li dir="ltr" className="text-start">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="break-all transition-colors hover:text-white">
              {SUPPORT_EMAIL}
            </a>
          </li>
        </FooterColumn>
      </div>

      {/* Oversized wordmark, cut off by the bottom edge */}
      <p
        aria-hidden="true"
        className="font-display pointer-events-none select-none text-center text-[22vw] leading-[0.8] font-extrabold lg:text-[200px]"
        style={{ color: 'transparent', WebkitTextStroke: `1px ${FOOTER_RULE}`, marginBottom: '-0.12em' }}
        dir="ltr"
      >
        Denttag
      </p>

      <div className="relative border-t" style={{ borderColor: FOOTER_RULE, background: 'var(--hero-card-bg)' }}>
        <div
          className={`mx-auto flex max-w-[1240px] flex-col items-center gap-1.5 px-5 py-5 text-center text-xs sm:flex-row sm:justify-between sm:px-6 ${reserveDockSpace ? 'pb-24 sm:pb-5 sm:pe-24' : ''}`}
        >
          <span>{copyright}</span>
          <PoweredBy color={FOOTER_ACCENT} />
        </div>
      </div>
    </footer>
  )
}

function FooterColumn({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <nav aria-label={title} className={className}>
      <h2 className="text-xs font-extrabold text-white">{title}</h2>
      <ul className="mt-4 space-y-2.5">{children}</ul>
    </nav>
  )
}

function ContactCoin({ href, label, external = false, children }: { href: string; label: string; external?: boolean; children: ReactNode }) {
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener' : undefined}
      className="flex h-10 w-10 items-center justify-center rounded-full border text-white transition hover:-translate-y-0.5 hover:bg-white/10"
      style={{ borderColor: FOOTER_RULE }}
    >
      {children}
    </a>
  )
}

/** The landing page may load after navigation, so look for the section a few times before giving up. */
function scrollWhenRendered(id: string, triesLeft: number) {
  const el = document.getElementById(id)
  if (el) {
    el.scrollIntoView({ block: 'start' })
    return
  }
  if (triesLeft > 0) window.setTimeout(() => scrollWhenRendered(id, triesLeft - 1), SECTION_WAIT_STEP_MS)
}

/** Link to a landing-page section; from another public page it opens the landing first. */
function SectionLink({ id, children }: { id: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    const here = document.getElementById(id)
    if (here) {
      here.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    navigatePublic('/home')
    scrollWhenRendered(id, SECTION_WAIT_TRIES)
  }
  return (
    <a href={`${appHref('/home')}#${id}`} onClick={onClick} className="transition-colors hover:text-white">
      {children}
    </a>
  )
}
