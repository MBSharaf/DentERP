import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import { pickLang } from '../../api/enums'
import type { Lang } from '../../i18n/translations'
import { ChartLineUp } from '../icons'

const REVEAL_SHIFT_PX = 24
const REVEAL_S = 0.5
const REVEAL_AMOUNT = 0.3
const STAGGER_S = 0.08
const STAGE_PULSE_S = 1.6
const METER_FILL_S = 0.9
/** Reveal order of the three pillar cards. */
const ORDER_PRODUCTION = 0
const ORDER_ACCOUNTING = 1
const ORDER_INVENTORY = 2
/** Index of the stage the sample case is in (milling). */
const SAMPLE_CURRENT_STAGE = 2

const REVEAL_FROM = { opacity: 0, y: REVEAL_SHIFT_PX }
const REVEAL_TO = { opacity: 1, y: 0 }
const REVEAL_VIEWPORT = { once: true, amount: REVEAL_AMOUNT }

interface WhyDenttagSectionProps {
  lang: Lang
}

/** "Why Denttag?": three pillars, each shown with a small picture of what it does. */
export function WhyDenttagSection({ lang }: WhyDenttagSectionProps) {
  const t = (ar: string, en: string, fr: string) => pickLang(lang, ar, en, fr)
  const reduceMotion = useReducedMotion()
  const sample = t('مثال توضيحي', 'Illustration', 'Illustration')

  const reveal = (order: number) => ({
    initial: reduceMotion ? false : REVEAL_FROM,
    whileInView: REVEAL_TO,
    viewport: REVEAL_VIEWPORT,
    transition: { duration: REVEAL_S, delay: order * STAGGER_S, ease: 'easeOut' as const },
  })

  return (
    <section id="erp-pillars" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
      <div className="max-w-3xl">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold"
          style={{ background: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}
        >
          <ChartLineUp size={14} />
          {t('لماذا دنت تاج؟', 'Why Denttag?', 'Pourquoi Denttag ?')}
        </span>
        <h2 className="font-display mt-3 text-2xl font-extrabold sm:text-4xl">
          {t('ليس مجرد أداة تتبع حالات — بل نظام ERP مالي وإنتاجي متكامل', 'Not just a case tracker — a complete Production + Financial ERP', 'Bien plus qu’un suivi — un ERP complet de production et finance')}
        </h2>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <motion.div className="lg:col-span-7" {...reveal(ORDER_PRODUCTION)}>
          <PillarCard
            num="01"
            title={t('الإنتاج والـ CAD/CAM', 'Production & CAD/CAM', 'Production & CAD/CAM')}
            points={[
              t('مسارات إنتاج وأقسام تفصّلها على مقاس معملك', 'Departments & workflows shaped to your lab', 'Départements et workflows à votre mesure'),
              t('معاينة 3D STL وموافقة الطبيب وإصدارات التصميم', '3D STL preview, doctor approvals & design versions', 'Aperçu 3D STL, validations et versions'),
              t('تصنيع خارجي وإعادة تصنيع على مستوى السن', 'Outsourcing and tooth-level remakes', 'Sous-traitance et reprises par dent'),
            ]}
            visual={<StageStrip lang={lang} animate={!reduceMotion} caption={sample} />}
          />
        </motion.div>

        <motion.div className="lg:col-span-5" {...reveal(ORDER_ACCOUNTING)}>
          <PillarCard
            num="02"
            title={t('الحسابات والفواتير', 'Accounting & invoicing', 'Comptabilité & facturation')}
            points={[
              t('فواتير مفردة ومجمعة بشعار معملك', 'Single & consolidated invoices with your logo', 'Factures unitaires et groupées à votre logo'),
              t('قيد مزدوج تلقائي مع كل فاتورة ودفعة', 'Automatic double entry for every invoice and payment', 'Double entrée automatique à chaque facture'),
              t('كشف حساب لكل طبيب ومورد، وعمولات الفنيين', 'Doctor & supplier statements, technician commissions', 'Relevés dentistes et fournisseurs, commissions'),
            ]}
            visual={<JournalEntry lang={lang} caption={sample} />}
          />
        </motion.div>

        <motion.div className="lg:col-span-12" {...reveal(ORDER_INVENTORY)}>
          <PillarCard
            num="03"
            wide
            title={t('المخزون وبلوكات الخراطة', 'Inventory & milling blocks', 'Stock & blocs d’usinage')}
            points={[
              t('كل بلوك ليه كود، وتعرف اتخرط منه أنهي حالة', 'Every block has a code, traced to the cases milled from it', 'Chaque bloc codé et relié à ses cas'),
              t('فواتير مشتريات الموردين وتكلفة الخامة الحقيقية', 'Supplier purchases and real material cost', 'Achats fournisseurs et coût réel'),
              t('تنبيه قبل ما الخامة تخلص', 'Alerts before a material runs out', 'Alerte avant rupture'),
            ]}
            visual={<BlockStock lang={lang} animate={!reduceMotion} caption={sample} />}
          />
        </motion.div>
      </div>
    </section>
  )
}

interface PillarCardProps {
  num: string
  title: string
  points: string[]
  visual: ReactNode
  wide?: boolean
}

function PillarCard({ num, title, points, visual, wide = false }: PillarCardProps) {
  return (
    <article
      className={`bento-card relative flex h-full flex-col gap-6 overflow-hidden p-6 sm:p-7 ${wide ? 'lg:flex-row lg:items-center' : ''}`}
    >
      <div className={wide ? 'lg:w-5/12' : ''}>
        <span
          aria-hidden="true"
          className="font-num block text-5xl font-extrabold leading-none"
          style={{ color: 'transparent', WebkitTextStroke: '1.5px var(--brand-teal)' }}
        >
          {num}
        </span>
        <h3 className="font-display mt-3 text-lg font-extrabold sm:text-xl">{title}</h3>
        <ul className="mt-4 divide-y text-sm" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}>
          {points.map((p) => (
            <li key={p} className="py-2.5 leading-6" style={{ borderColor: 'var(--border-hairline)' }}>
              {p}
            </li>
          ))}
        </ul>
      </div>
      <div className={`mt-auto ${wide ? 'lg:mt-0 lg:flex-1' : ''}`}>{visual}</div>
    </article>
  )
}

function VisualFrame({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="rounded-2xl border p-4" style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-2)' }}>
      {children}
      <figcaption className="mt-3 text-[11px] font-semibold" style={{ color: 'var(--ink-subtle)' }}>
        {caption}
      </figcaption>
    </figure>
  )
}

function StageStrip({ lang, animate, caption }: { lang: Lang; animate: boolean; caption: string }) {
  const stages = [
    pickLang(lang, 'استلام', 'Intake', 'Réception'),
    pickLang(lang, 'تصميم', 'Design', 'Design'),
    pickLang(lang, 'خراطة', 'Milling', 'Usinage'),
    pickLang(lang, 'تشطيب', 'Finishing', 'Finition'),
    pickLang(lang, 'تسليم', 'Delivery', 'Livraison'),
  ]
  const current = SAMPLE_CURRENT_STAGE
  return (
    <VisualFrame caption={caption}>
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
        <span className="font-mono-code" dir="ltr">
          C-2026-0412
        </span>
        <span>{pickLang(lang, 'تاج زيركون · 3 وحدات', 'Zirconia crown · 3 units', 'Couronne zircone · 3 unités')}</span>
      </div>
      <ol className="mt-3 grid grid-cols-5 gap-1.5">
        {stages.map((label, idx) => {
          const done = idx < current
          const now = idx === current
          return (
            <li key={label} className="flex flex-col gap-1.5">
              <span className="relative block h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--border-hairline)' }}>
                {(done || now) && (
                  <span className="absolute inset-0 rounded-full" style={{ background: done ? 'var(--brand-teal-solid)' : 'var(--accent-coral)' }} />
                )}
                {now && animate && (
                  <motion.span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-white/60"
                    animate={{ opacity: [0, 1, 0] }}
                    transition={{ duration: STAGE_PULSE_S, repeat: Infinity }}
                  />
                )}
              </span>
              <span className="truncate text-[11px] font-bold" style={{ color: now ? 'var(--accent-coral-ink)' : 'var(--ink-muted)' }}>
                {label}
              </span>
            </li>
          )
        })}
      </ol>
    </VisualFrame>
  )
}

function JournalEntry({ lang, caption }: { lang: Lang; caption: string }) {
  const rows = [
    { account: pickLang(lang, '1200 · مدينين الأطباء', '1200 · Doctors receivable', '1200 · Clients dentistes'), debit: '4,200', credit: '' },
    { account: pickLang(lang, '4100 · إيرادات الخدمات', '4100 · Service revenue', '4100 · Revenus des services'), debit: '', credit: '4,200' },
  ]
  return (
    <VisualFrame caption={caption}>
      <table className="w-full text-[11px]">
        <thead>
          <tr style={{ color: 'var(--ink-muted)' }}>
            <th className="pb-2 text-start font-bold">{pickLang(lang, 'الحساب', 'Account', 'Compte')}</th>
            <th className="pb-2 text-end font-bold">{pickLang(lang, 'مدين', 'Debit', 'Débit')}</th>
            <th className="pb-2 text-end font-bold">{pickLang(lang, 'دائن', 'Credit', 'Crédit')}</th>
          </tr>
        </thead>
        <tbody className="font-semibold">
          {rows.map((r) => (
            <tr key={r.account} className="border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <td className="py-2">{r.account}</td>
              <td className="font-num py-2 text-end">{r.debit}</td>
              <td className="font-num py-2 text-end">{r.credit}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ background: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
        {pickLang(lang, 'القيد متوازن', 'Entry balanced', 'Écriture équilibrée')}
      </p>
    </VisualFrame>
  )
}

function BlockStock({ lang, animate, caption }: { lang: Lang; animate: boolean; caption: string }) {
  const blocks = [
    { name: pickLang(lang, 'زيركون 98 مم · A2', 'Zirconia 98 mm · A2', 'Zircone 98 mm · A2'), left: '72%', low: false },
    { name: pickLang(lang, 'إيماكس CAD · HT', 'e.max CAD · HT', 'e.max CAD · HT'), left: '46%', low: false },
    { name: pickLang(lang, 'PMMA مؤقت', 'PMMA temporary', 'PMMA provisoire'), left: '12%', low: true },
  ]
  return (
    <VisualFrame caption={caption}>
      <ul className="space-y-3">
        {blocks.map((b) => (
          <li key={b.name}>
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span>{b.name}</span>
              <span className="font-num" style={{ color: b.low ? 'var(--accent-coral-ink)' : 'var(--ink-muted)' }}>
                {b.left}
                {b.low ? ` · ${pickLang(lang, 'قرب يخلص', 'running low', 'stock bas')}` : ''}
              </span>
            </div>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-full" style={{ background: 'var(--border-hairline)' }}>
              <motion.span
                className="block h-full rounded-full"
                style={{ background: b.low ? 'var(--accent-coral)' : 'var(--brand-teal-solid)' }}
                initial={animate ? { width: 0 } : { width: b.left }}
                whileInView={{ width: b.left }}
                viewport={REVEAL_VIEWPORT}
                transition={{ duration: METER_FILL_S, ease: 'easeOut' }}
              />
            </span>
          </li>
        ))}
      </ul>
    </VisualFrame>
  )
}
