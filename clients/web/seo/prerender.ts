/**
 * Build-time SEO for the single-page app.
 *
 * Writes one HTML file per public page (dist/about.html, dist/legal/terms.html, ...) with the page's own
 * title, description, canonical URL, Open Graph tags, JSON-LD structured data and a static copy of the
 * page text. Search engines and AI crawlers that do not run JavaScript read that text; browsers hide it
 * and React replaces it on mount. Also writes robots.txt, sitemap.xml and llms.txt.
 * nginx serves /about from about.html (try_files $uri $uri.html ...).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'
import { ALL_PLAN_INCLUDES, FAQ_ITEMS, JOURNEY_STEPS, PRICING_PLANS } from '../src/content/landingContent.ts'
import { LEGAL_DOCS, LEGAL_UPDATED_AT, SUPPORT_PHONE, SUPPORT_PHONE_INTL } from '../src/content/legalDocs.ts'

const DEFAULT_SITE = 'https://denttag.com'
const BRAND = 'دنت تاج Denttag'
const OG_IMAGE = '/og-image.png'

interface SeoPage {
  path: string
  title: string
  description: string
  body: string
  jsonLd: object[]
  priority: string
  index: boolean
}

const esc = (s: string): string =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

const HOME_POSITION = 1
const PAGE_POSITION = 2

/** Removes one trailing slash: "https://denttag.com/" becomes "https://denttag.com". */
const trimSlash = (s: string): string => (s.endsWith('/') ? s.slice(0, -1) : s)

/** Replaces the content="..." value of the first tag that starts with `tagStart`, e.g. '<meta name="description"'. */
function setContent(html: string, tagStart: string, value: string): string {
  const tag = html.indexOf(tagStart)
  if (tag < 0) return html
  const marker = 'content="'
  const start = html.indexOf(marker, tag) + marker.length
  const end = html.indexOf('"', start)
  return html.slice(0, start) + esc(value) + html.slice(end)
}

/** Replaces the text between `open` and `close`, e.g. the <title> element. */
function setBetween(html: string, open: string, close: string, value: string): string {
  const start = html.indexOf(open)
  if (start < 0) return html
  const end = html.indexOf(close, start)
  return html.slice(0, start + open.length) + value + html.slice(end)
}

const list = (items: string[]): string => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`

const egp = (n: number): string => `${n.toLocaleString('en-US')} ج.م`

function organization(site: string): object {
  return {
    '@type': 'Organization',
    '@id': `${site}/#organization`,
    name: 'Denttag',
    alternateName: ['دنت تاج', 'DentERP'],
    url: `${site}/`,
    logo: `${site}/logo-mark.png`,
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: SUPPORT_PHONE_INTL,
      contactType: 'customer support',
      areaServed: 'EG',
      availableLanguage: ['Arabic', 'English', 'French'],
    },
  }
}

function software(site: string): object {
  return {
    '@type': 'SoftwareApplication',
    '@id': `${site}/#software`,
    name: 'Denttag — دنت تاج',
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Dental Laboratory Management Software',
    operatingSystem: 'Web, Android, iOS, Windows, macOS',
    inLanguage: ['ar', 'en', 'fr'],
    url: `${site}/`,
    description:
      'نظام سحابي لإدارة معامل الأسنان في مصر: استلام الحالات على مخطط 32 سن، مراحل الإنتاج، بوابة الطبيب، المخزن، الفواتير والمحاسبة.',
    publisher: { '@id': `${site}/#organization` },
    offers: [
      { '@type': 'Offer', name: 'تجربة مجانية 30 يوم', price: '0', priceCurrency: 'EGP' },
      ...PRICING_PLANS.map((p) => ({
        '@type': 'Offer',
        name: p.name.ar,
        price: String(p.price),
        priceCurrency: 'EGP',
        description: p.bonus.ar,
      })),
    ],
  }
}

function breadcrumb(site: string, name: string, path: string): object {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: HOME_POSITION, name: 'دنت تاج', item: `${site}/` },
      { '@type': 'ListItem', position: PAGE_POSITION, name, item: `${site}${path}` },
    ],
  }
}

const contactBlock = `<p>للتواصل: اتصال أو واتساب على <a href="tel:${SUPPORT_PHONE_INTL}">${SUPPORT_PHONE}</a>.</p>`

const nav = `<nav><a href="/">الرئيسية</a> · <a href="/about">من نحن</a> · <a href="/contact">تواصل معنا</a> · <a href="/signup">ابدأ التجربة المجانية</a> · <a href="/login">تسجيل الدخول</a></nav>`

function homePage(site: string): SeoPage {
  const faqs = FAQ_ITEMS.map((f) => `<h3>${esc(f.q.ar)}</h3><p>${esc(f.a.ar)}</p>`).join('')
  const faqsEn = FAQ_ITEMS.map((f) => `<h3>${esc(f.q.en)}</h3><p>${esc(f.a.en)}</p>`).join('')
  const steps = JOURNEY_STEPS.map((s) => `<h3>${esc(s.title.ar)}</h3><p>${esc(s.desc.ar)}</p>`).join('')
  const plans = PRICING_PLANS.map((p) => `<li>${esc(p.name.ar)}: ${egp(p.price)} (${esc(p.bonus.ar)})</li>`).join('')
  return {
    path: '/',
    title: 'دنت تاج — برنامج إدارة معامل الأسنان في مصر | Denttag Dental Lab Software',
    description:
      'برنامج سحابي لإدارة معمل الأسنان: استلام الحالات على مخطط 32 سن، تتبع مراحل الإنتاج، بوابة الطبيب على واتساب، المخزن، الفواتير والحسابات. جرّب 30 يوم مجاناً.',
    priority: '1.0',
    index: true,
    body: `${nav}
<h1>دنت تاج — برنامج إدارة معامل الأسنان في مصر</h1>
<p>دنت تاج (Denttag) نظام سحابي مصري لإدارة معامل الأسنان. سجّل الحالة على مخطط الأسنان الكامل (32 سن بترقيم FDI)، تابع كل حالة في أي مرحلة إنتاج، ابعت للطبيب رابط متابعة على واتساب، واطلع فواتير وحسابات تلقائية. يشتغل من الكمبيوتر والتابلت والموبايل بالعربي والإنجليزي والفرنسي.</p>
<h2>كل اللي معملك محتاجه في مكان واحد</h2>${list(ALL_PLAN_INCLUDES.map((i) => i.ar))}
<h2>رحلة الحالة داخل المعمل</h2>${steps}
<h2>الأسعار</h2><p>تجربة مجانية 30 يوم بكل المميزات. بعدها تختار باقة، والدفع بإنستا باي أو محفظة موبايل:</p><ul>${plans}</ul>
<h2>الأسئلة الشائعة</h2>${faqs}
<h2>Denttag — Dental Lab Management Software (Egypt)</h2>
<p>Denttag is a cloud ERP for dental laboratories: case intake on a 32-tooth FDI chart, production tracking by stage, a WhatsApp doctor portal with 3D STL design approval, outsourcing and remakes, inventory and milling blocks, lab-branded invoices and automatic double-entry accounting. 30-day free trial.</p>${faqsEn}
${contactBlock}`,
    jsonLd: [
      organization(site),
      { '@type': 'WebSite', '@id': `${site}/#website`, url: `${site}/`, name: BRAND, inLanguage: 'ar', publisher: { '@id': `${site}/#organization` } },
      software(site),
      {
        '@type': 'FAQPage',
        mainEntity: FAQ_ITEMS.map((f) => ({
          '@type': 'Question',
          name: f.q.ar,
          acceptedAnswer: { '@type': 'Answer', text: f.a.ar },
        })),
      },
    ],
  }
}

function aboutPage(site: string): SeoPage {
  return {
    path: '/about',
    title: 'من نحن — دنت تاج | نظام مصري لإدارة معامل الأسنان',
    description:
      'دنت تاج نظام سحابي مصري لإدارة معامل الأسنان، اتعمل علشان يريّح صاحب المعمل من الورق والإكسيل ويخليه يعرف كل حالة فين وكل جنيه راح فين.',
    priority: '0.6',
    index: true,
    body: `${nav}
<h1>من نحن</h1>
<p>دنت تاج نظام سحابي مصري لإدارة معامل الأسنان، اتعمل علشان يريّح صاحب المعمل من الورق والإكسيل ويخليه يعرف كل حالة فين وكل جنيه راح فين.</p>
${list([
  'مصمم لمعامل الأسنان: استلام الحالات على مخطط 32 سن، مراحل الإنتاج، وتوزيع الشغل على الفنيين.',
  'فواتير وحسابات تلقائية: فواتير مفردة أو مجمعة بهوية معملك، وقيود محاسبية مزدوجة، وكشوف حساب الأطباء.',
  'مخزن وبلوكات وعمولات: متابعة الخامات والبلوكات لكل حالة، وحساب عمولات ومرتبات الفنيين.',
  'بياناتك ملكك وفي أمان: عزل تام بين المعامل، صلاحيات لكل موظف، سجل رقابة، ونسخ احتياطية يومية مشفرة.',
])}
${contactBlock}`,
    jsonLd: [organization(site), breadcrumb(site, 'من نحن', '/about')],
  }
}

function contactPage(site: string): SeoPage {
  return {
    path: '/contact',
    title: 'تواصل معنا — دنت تاج',
    description: `عندك سؤال عن برنامج دنت تاج لمعامل الأسنان أو عايز عرض لمعملك؟ اتصل أو ابعت واتساب على ${SUPPORT_PHONE}.`,
    priority: '0.5',
    index: true,
    body: `${nav}<h1>تواصل معنا</h1><p>سؤال عن النظام، عرض لمعملك، أو محتاج مساعدة؟ ابعتلنا وهنرد عليك في أقرب وقت.</p>${contactBlock}`,
    jsonLd: [{ '@type': 'ContactPage', url: `${site}/contact`, about: { '@id': `${site}/#organization` } }, organization(site), breadcrumb(site, 'تواصل معنا', '/contact')],
  }
}

function authPage(path: string, title: string, description: string, h1: string): SeoPage {
  return { path, title, description, priority: '0.4', index: true, body: `${nav}<h1>${esc(h1)}</h1><p>${esc(description)}</p>`, jsonLd: [] }
}

function legalPages(site: string): SeoPage[] {
  return LEGAL_DOCS.map((doc) => {
    const path = `/legal/${doc.slug}`
    const sections = doc.sections.ar
      .map(
        (s) =>
          `<h2>${esc(s.heading)}</h2>${(s.paragraphs ?? []).map((p) => `<p>${esc(p)}</p>`).join('')}${s.bullets ? list(s.bullets) : ''}`,
      )
      .join('')
    return {
      path,
      title: `${doc.title.ar} — دنت تاج`,
      description: doc.summary.ar,
      priority: '0.3',
      index: true,
      body: `${nav}<h1>${esc(doc.title.ar)}</h1><p>آخر تحديث: ${LEGAL_UPDATED_AT}</p>${sections}`,
      jsonLd: [breadcrumb(site, doc.title.ar, path)],
    }
  })
}

function buildPages(site: string): SeoPage[] {
  return [
    homePage(site),
    aboutPage(site),
    contactPage(site),
    authPage(
      '/signup',
      'سجّل معملك مجاناً — تجربة 30 يوم | دنت تاج',
      'أنشئ حساب معملك على دنت تاج وجرّب كل المميزات 30 يوم مجاناً بدون كارت.',
      'ابدأ تجربة دنت تاج المجانية',
    ),
    authPage('/login', 'تسجيل الدخول — دنت تاج', 'ادخل على حساب معملك أو حساب الطبيب في دنت تاج.', 'تسجيل الدخول إلى دنت تاج'),
    ...legalPages(site),
  ]
}

function renderHtml(template: string, page: SeoPage, site: string): string {
  const url = `${site}${page.path === '/' ? '/' : page.path}`
  const head = [
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:locale" content="ar_EG" />`,
    page.index ? '<meta name="robots" content="index, follow, max-image-preview:large" />' : '<meta name="robots" content="noindex" />',
    page.jsonLd.length
      ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': page.jsonLd }).replaceAll('<', '\\u003c')}</script>`
      : '',
    // The static copy is for crawlers; browsers running the app never show it.
    '<style>.js #seo-static{display:none}#seo-static{max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;line-height:1.8}</style>',
    '<script>document.documentElement.classList.add("js")</script>',
  ]
    .filter(Boolean)
    .join('\n    ')

  const metas: [string, string][] = [
    ['<meta\n      name="description"', page.description],
    ['<meta property="og:title"', page.title],
    ['<meta\n      property="og:description"', page.description],
    ['<meta name="twitter:title"', page.title],
    ['<meta\n      name="twitter:description"', page.description],
  ]
  const withMeta = metas.reduce((html, [tagStart, value]) => setContent(html, tagStart, value), template)
  return setBetween(withMeta, '<title>', '</title>', esc(page.title))
    .replaceAll('content="./og-image.png"', `content="${site}${OG_IMAGE}"`)
    .replace('</head>', `    ${head}\n  </head>`)
    .replace('<div id="root">', `<div id="root">\n      <main id="seo-static">${page.body}</main>`)
}

function robots(site: string): string {
  return `User-agent: *
Allow: /
Disallow: /api/
Disallow: /doctor-portal/
Disallow: /supplier-order/

Sitemap: ${site}/sitemap.xml
`
}

function sitemap(site: string, pages: SeoPage[]): string {
  const urls = pages
    .filter((p) => p.index)
    .map(
      (p) =>
        `  <url><loc>${site}${p.path === '/' ? '/' : p.path}</loc><lastmod>${LEGAL_UPDATED_AT}</lastmod><priority>${p.priority}</priority></url>`,
    )
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

function llms(site: string): string {
  const plans = PRICING_PLANS.map((p) => `- ${p.name.en}: ${p.price.toLocaleString('en-US')} EGP (${p.bonus.en})`).join('\n')
  const faqs = FAQ_ITEMS.map((f) => `### ${f.q.en}\n${f.a.en}`).join('\n\n')
  return `# Denttag (دنت تاج)

> Denttag is a cloud ERP for dental laboratories in Egypt. It covers case intake on a 32-tooth FDI chart, production tracking by stage, a WhatsApp doctor portal with 3D STL design approval, outsourcing and remakes, inventory and milling blocks, lab-branded invoices and automatic double-entry accounting. Interface in Arabic, English and French. Works in any browser and installs as an app on phones and computers.

## Key facts
- Website: ${site}/
- For: dental laboratories and dental technicians in Egypt; dentists follow their cases through the doctor portal.
- Free trial: 30 days, all features, no card.
- Payment: InstaPay or mobile wallet to ${SUPPORT_PHONE}, confirmed by the Denttag team.
- Support: phone or WhatsApp ${SUPPORT_PHONE}.
- Data: each lab's data is isolated; daily encrypted backups; full data export at any time.

## Pricing
${plans}

## Pages
- [Home](${site}/)
- [About](${site}/about)
- [Contact](${site}/contact)
- [Start free trial](${site}/signup)
${LEGAL_DOCS.map((d) => `- [${d.title.en}](${site}/legal/${d.slug})`).join('\n')}

## FAQ
${faqs}
`
}

export function seoPrerender(): Plugin {
  let outDir = 'dist'
  return {
    name: 'denttag-seo-prerender',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      // The GitHub Pages preview lives under a sub-path and is not the public site.
      if (process.env.VITE_BASE_PATH && process.env.VITE_BASE_PATH !== '/') return
      const site = trimSlash(process.env.SITE_URL || DEFAULT_SITE)
      const template = readFileSync(join(outDir, 'index.html'), 'utf8')
      const pages = buildPages(site)
      pages.forEach((page) => {
        const file = page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`
        const target = join(outDir, file)
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, renderHtml(template, page, site))
      })
      writeFileSync(join(outDir, 'robots.txt'), robots(site))
      writeFileSync(join(outDir, 'sitemap.xml'), sitemap(site, pages))
      writeFileSync(join(outDir, 'llms.txt'), llms(site))
    },
  }
}
