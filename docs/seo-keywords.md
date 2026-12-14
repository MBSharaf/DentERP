# Denttag — Search keywords and SEO / GEO / AEO setup

Search volumes are not measured yet (no keyword-data tool was run). After 4–6 weeks, read the real
queries in Google Search Console → Performance and move the winners into titles and new pages.

## Keyword clusters

| Cluster | Arabic (Egypt) | English |
|---|---|---|
| Core product | برنامج معامل الأسنان، برنامج ادارة معمل اسنان، سيستم معمل اسنان، نظام ادارة معامل الاسنان | dental lab software, dental lab management software, dental laboratory ERP |
| Location | برنامج معمل اسنان مصر، برنامج معامل اسنان في القاهرة | dental lab software Egypt |
| Jobs to be done | متابعة حالات معمل الاسنان، تتبع الحالات في المعمل، حسابات معمل الاسنان، فواتير معمل اسنان، كشف حساب الدكتور | dental case tracking, dental lab invoicing, dental lab accounting |
| Production | مراحل تصنيع التركيبات، خراطة الزيركون، CAD CAM معمل اسنان، ملفات STL | dental lab workflow, CAD/CAM lab workflow, STL design approval |
| Doctor side | بوابة الطبيب، متابعة الحالة مع الدكتور على واتساب | dentist portal for dental lab |
| Inventory & staff | مخزن معمل اسنان، بلوكات الزيركون، عمولات الفنيين، مرتبات فنيين الاسنان | dental lab inventory, technician commission |
| Alternatives | بديل الاكسيل لمعمل الاسنان، برنامج بدل الورق في المعمل | dental lab spreadsheet alternative |
| Brand | دنت تاج، Denttag، DentERP | Denttag |

## What is in place (live since 2026-12-14)

- Each public page (/, /about, /contact, /signup, /login, /legal/*) is prerendered at build time by
  `clients/web/seo/prerender.ts`, with its own title, description, canonical URL, Open Graph tags and the
  page text in plain HTML, so crawlers that do not run JavaScript (most AI crawlers) can read it.
- Structured data (JSON-LD): Organization, WebSite, SoftwareApplication with the real plan prices in EGP,
  FAQPage, BreadcrumbList.
- `robots.txt` (blocks /api, doctor-portal and supplier-order token links), `sitemap.xml`, and `llms.txt`
  (a plain summary for AI assistants: GEO / AEO).
- Google Search Console: property `https://denttag.com/` verified by meta tag; sitemap submitted.

## Next steps that bring traffic

1. Google Business Profile for Denttag (needs the owner's account and a phone check).
2. Articles answering real questions, one page each, e.g. "ازاي تحسب تكلفة الحالة في معمل الاسنان",
   "ازاي تنظم مراحل الشغل في المعمل", "الفرق بين الزيركون والإيماكس للفني". Each answers the question in the
   first two sentences (this is what AI answers and featured snippets quote).
3. Listings and backlinks: Egyptian dental groups and pages on Facebook, dental syndicate and supplier
   sites, software directories (Capterra, G2, SaaSworthy).
4. Ask the first labs for honest reviews; never invent reviews or numbers.
