import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from 'framer-motion'
import { useRef, useState } from 'react'
import { pickLang } from '../../api/enums'
import { JOURNEY_STEPS, tr3, type JourneyStepItem } from '../../content/landingContent'
import type { Lang } from '../../i18n/translations'
import { BrandMark } from '../BrandMark'
import { CheckCircle, Kanban } from '../icons'

/** Viewport heights of scrolling spent on each step while the desktop stage is pinned. */
const VH_PER_STEP = 70
/** Header height (px) the pinned stage sits under. */
const PINNED_TOP_PX = 88
const RAIL_STIFFNESS = 140
const RAIL_DAMPING = 28
const RAIL_MASS = 0.4
const CARD_SHIFT_PX = 18
const CARD_EXIT_SHIFT_PX = -14
const CARD_SWAP_S = 0.32
const REVEAL_AMOUNT = 0.35
const REVEAL_S = 0.45
/** Scroll to the middle of a step's slice so the step is clearly active. */
const SLICE_MIDDLE = 0.5
const IDLE_STEP_OPACITY = 0.72

const RAIL_SPRING = { stiffness: RAIL_STIFFNESS, damping: RAIL_DAMPING, mass: RAIL_MASS }
const CARD_ENTER = { opacity: 0, y: CARD_SHIFT_PX }
const CARD_SHOWN = { opacity: 1, y: 0 }
const CARD_EXIT = { opacity: 0, y: CARD_EXIT_SHIFT_PX }
const CARD_TIMING = { duration: CARD_SWAP_S, ease: 'easeOut' } as const
const REVEAL_VIEWPORT = { once: true, amount: REVEAL_AMOUNT }
const REVEAL_TIMING = { duration: REVEAL_S, ease: 'easeOut' } as const

interface JourneySectionProps {
  lang: Lang
}

/**
 * "Case journey, step by step". Desktop pins the stage and walks through the steps as the
 * visitor scrolls, with a rail that fills along the way. Phones get a stacked list where
 * each step slides in once it scrolls into view.
 */
export function JourneySection({ lang }: JourneySectionProps) {
  const t = (ar: string, en: string, fr: string) => pickLang(lang, ar, en, fr)
  const reduceMotion = useReducedMotion()
  const trackRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const count = JOURNEY_STEPS.length

  const { scrollYProgress } = useScroll({ target: trackRef, offset: ['start start', 'end end'] })
  const rail = useSpring(scrollYProgress, RAIL_SPRING)
  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    setActive(Math.min(count - 1, Math.max(0, Math.floor(p * count))))
  })

  /** Clicking a step scrolls the pinned track to the middle of that step's slice. */
  const goTo = (idx: number) => {
    const track = trackRef.current
    if (!track) return
    const travel = track.offsetHeight - window.innerHeight
    const top = track.getBoundingClientRect().top + window.scrollY + (travel * (idx + SLICE_MIDDLE)) / count
    window.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' })
  }

  const step = JOURNEY_STEPS[active] ?? JOURNEY_STEPS[0]

  return (
    <section id="journey" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-3xl text-center">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold"
          style={{ background: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
        >
          <Kanban size={14} />
          {t('رحلة الحالة خطوة بخطوة', 'End-to-End Case Journey', 'Parcours complet d’un cas')}
        </span>
        <h2 className="font-display mt-3 text-2xl font-extrabold sm:text-4xl">
          {t('من باب معملك وحتى عيادة الطبيب.. بكل وضوح', 'From lab intake to clinic delivery — every step accounted for', 'De la porte du laboratoire au cabinet du dentiste')}
        </h2>
      </div>

      {/* Desktop: pinned stage driven by scroll */}
      <div ref={trackRef} className="relative mt-10 hidden lg:block" style={{ height: `${count * VH_PER_STEP}vh` }}>
        <div className="sticky grid grid-cols-[0.95fr_1.05fr] items-start gap-8" style={{ top: PINNED_TOP_PX }}>
          <div className="relative ps-7">
            {/* Progress rail */}
            <span aria-hidden="true" className="absolute inset-y-2 start-2.5 w-0.5 rounded-full" style={{ background: 'var(--border-hairline)' }} />
            <motion.span
              aria-hidden="true"
              className="absolute inset-y-2 start-2.5 w-0.5 origin-top rounded-full"
              style={{ background: 'var(--brand-teal-solid)', scaleY: rail }}
            />
            <ol className="space-y-2">
              {JOURNEY_STEPS.map((s, idx) => (
                <StepRow key={s.num} step={s} lang={lang} active={idx === active} done={idx < active} onSelect={() => goTo(idx)} />
              ))}
            </ol>
          </div>

          <div className="bento-hero relative min-h-[420px] overflow-hidden rounded-3xl p-8">
            <AnimatePresence mode="wait">
              <motion.div key={step.num} initial={CARD_ENTER} animate={CARD_SHOWN} exit={CARD_EXIT} transition={CARD_TIMING}>
                <StepDetail step={step} lang={lang} />
              </motion.div>
            </AnimatePresence>
            <p className="font-num mt-6 text-xs font-bold text-white/55" aria-live="polite">
              {active + 1} / {count}
            </p>
          </div>
        </div>
      </div>

      {/* Phones and tablets: stacked steps that slide in */}
      <ol className="relative mt-10 space-y-4 ps-7 lg:hidden">
        <span aria-hidden="true" className="absolute inset-y-3 start-2.5 w-0.5 rounded-full" style={{ background: 'var(--border-hairline)' }} />
        {JOURNEY_STEPS.map((s) => (
          <motion.li
            key={s.num}
            className="relative"
            initial={reduceMotion ? false : CARD_ENTER}
            whileInView={CARD_SHOWN}
            viewport={REVEAL_VIEWPORT}
            transition={REVEAL_TIMING}
          >
            <span
              aria-hidden="true"
              className="absolute -start-[26px] top-6 h-3 w-3 rounded-full border-2"
              style={{ borderColor: 'var(--brand-teal-solid)', background: 'var(--bg-canvas)' }}
            />
            <div className="bento-hero overflow-hidden rounded-3xl p-5 sm:p-6">
              <StepDetail step={s} lang={lang} />
            </div>
          </motion.li>
        ))}
      </ol>
    </section>
  )
}

interface StepRowProps {
  step: JourneyStepItem
  lang: Lang
  active: boolean
  done: boolean
  onSelect: () => void
}

function StepRow({ step, lang, active, done, onSelect }: StepRowProps) {
  const dotColor = active || done ? 'var(--brand-teal-solid)' : 'var(--border-strong)'
  return (
    <li className="relative">
      <span
        aria-hidden="true"
        className="absolute -start-[25px] top-5 h-3 w-3 rounded-full border-2 transition-colors"
        style={{ borderColor: dotColor, background: active ? dotColor : 'var(--bg-canvas)' }}
      />
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? 'step' : undefined}
        className="flex w-full cursor-pointer items-start gap-3.5 rounded-2xl border p-4 text-start transition"
        style={{
          borderColor: active ? 'var(--brand-teal)' : 'transparent',
          background: active ? 'var(--bg-surface-solid)' : 'transparent',
          opacity: active ? 1 : IDLE_STEP_OPACITY,
        }}
      >
        <span className="font-mono-code pt-0.5 text-xs font-extrabold" style={{ color: active ? 'var(--brand-teal-ink)' : 'var(--ink-muted)' }}>
          {step.num}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-extrabold" style={{ color: active ? 'var(--brand-teal-ink)' : 'var(--ink-muted)' }}>
            {tr3(step.stageBadge, lang)}
          </span>
          <span className="mt-0.5 block text-sm font-extrabold leading-snug">{tr3(step.title, lang)}</span>
        </span>
      </button>
    </li>
  )
}

function StepDetail({ step, lang }: { step: JourneyStepItem; lang: Lang }) {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-full bg-teal/25 px-3 py-1 text-xs font-extrabold text-teal">
          {step.num} · {tr3(step.stageBadge, lang)}
        </span>
        <BrandMark size={30} variant="dark" />
      </div>
      <h3 className="font-display mt-4 text-xl font-extrabold leading-snug text-white sm:text-2xl">{tr3(step.title, lang)}</h3>
      <p className="mt-3 text-sm leading-7 text-white/80">{tr3(step.desc, lang)}</p>
      <ul className="mt-5 space-y-2.5">
        {step.bullets.map((b) => (
          <li key={b.en} className="flex items-start gap-2.5 text-xs font-semibold text-white/90 sm:text-sm">
            <CheckCircle size={18} className="mt-0.5 shrink-0 text-[#08C4B4]" />
            <span>{tr3(b, lang)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 rounded-2xl border border-white/12 bg-white/6 px-4 py-3 text-xs font-bold text-[#9FD0D3]">
        {tr3(step.highlightMetric, lang)}
      </p>
    </>
  )
}
